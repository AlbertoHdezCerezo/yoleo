import { JobQueued } from '../../events/jobs/job_queued.js'
import { Account } from '../../models/account.js'
import { Download } from '../../models/download.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { Job, JobType } from '../../models/job.js'
import { BaseManager } from '../base_manager.js'
import { SaveManager } from '../configurations/save_manager.js'

/** The lane a download's job waits in first: fetching and checking the file. */
const FIRST_LANE = 'fetch'

/**
 * Sends a link to the reMarkable (UC8, DL-2): saves the download and its
 * first attempt, saves the attempt's job pending, and tells the background
 * worker with `JobQueued`, so the reader can do something else while it runs
 * (PE-1). It runs in the page and does only short work: the job runs in the
 * background, where its attempt follows it from the job's start on. The folder flags save the
 * reader's folder first, into the site's configuration or the default's
 * (UC7). With no account connected, the download is kept, its attempt
 * failed with `NO_ACCOUNT`, to be sent after connecting (DL-15), and no job
 * is saved. The other open pages hear of the download and its attempt
 * through the models' own events, as they are saved. See
 * docs/design/downloads.md#starting-recording-and-listing.
 *
 * Links, names and folders are the reader's: never logged (SE-5).
 *
 * @example
 * const started = await Managers.Downloads.Start.call(context, { link, name: 'Attention', folderPath: '/Papers', folderForSite: true })
 * started instanceof Job       // queued; its attempt is (await Attempt.forJob(started))
 * started.errors               // a Download: the name or folder the model refused; nothing saved then
 * await started.latestAttempt() // a Download, valid: failed with NO_ACCOUNT, as no account is connected
 */
export class StartManager extends BaseManager {
  /**
   * @param {import('../../context/provided_context.js').ApplicationContext} context the page's application context
   * @param {object} values
   * @param {string} values.link
   * @param {string} [values.name] the reader's; the link's otherwise (DL-4)
   * @param {string | null} [values.folderPath] the reader's; the configuration's otherwise
   * @param {boolean} [values.folderForSite] saves the folder as the configuration of the link's site
   * @param {boolean} [values.folderAsDefault] saves the folder as the default configuration's
   * @returns {Promise<Job | Download>} the job queued for the download's attempt; the download when no job is:
   *   unsaved, with its `errors`, when it breaks a rule, or saved, its attempt failed with `NO_ACCOUNT`
   */
  async call (context, { link, name, folderPath = null, folderForSite = false, folderAsDefault = false }) {
    if (folderForSite) await this.#saveSiteFolder(link, folderPath)
    if (folderAsDefault) await this.#saveDefaultFolder(folderPath)

    const download = await Download.start({ link, name, folderPath })
    if (download.errors.length > 0) return download

    const attempt = await download.latestAttempt()
    if (attempt.accountId === null) return download

    const job = await this.#job(download, attempt)
    // The attempt is not written once its job is saved: the worker may pull it at once, and its attempt follows it
    // in the background from then on. A write here could undo one there.
    await job.save()
    await context.publish(new JobQueued({}, { sender: context.sender }))
    return job
  }

  /**
   * Saves the folder as the configuration of the link's site, a new one or the
   * one it has. One the model refuses is not saved, and the download goes on.
   *
   * @param {string} link
   * @param {string | null} folderPath
   * @returns {Promise<void>}
   */
  async #saveSiteFolder (link, folderPath) {
    const site = new URL(link).hostname
    const configuration = await DownloadConfiguration.forSite(site)
    await SaveManager.call({ id: configuration?.id, kind: 'site', site, folderPath })
  }

  /**
   * Saves the folder as the default configuration's. One the model refuses is
   * not saved, and the download goes on.
   *
   * @param {string | null} folderPath
   * @returns {Promise<void>}
   */
  async #saveDefaultFolder (folderPath) {
    const configuration = await DownloadConfiguration.default()
    await SaveManager.call({ id: configuration.id, folderPath })
  }

  /**
   * @param {Download} download
   * @param {import('../../models/attempt.js').Attempt} attempt queued, for a connected account
   * @returns {Promise<Job>} the attempt's job, pending in the fetch lane, with what its stages use; not saved
   */
  async #job (download, attempt) {
    const account = await Account.find(attempt.accountId)
    const { sizeLimit, acceptedFormats } = attempt.configuration
    return new Job({
      type: JobType.DOWNLOAD,
      lane: FIRST_LANE,
      input: {
        attemptId: attempt.id,
        link: download.link,
        sizeLimit,
        acceptedFormats,
        // The send stage checks the file goes to this cloud account (#140).
        accountId: account.cloudAccountId,
        folderPath: attempt.folderPath,
        name: attempt.documentName
      },
      queuedAt: attempt.startedAt
    })
  }
}
