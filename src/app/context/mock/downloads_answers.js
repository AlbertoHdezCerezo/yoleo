import { DocumentUrl } from '../../../lib/link_scraper/document_url.js'
import { NoAccount } from '../../events/account/no_account.js'
import { DownloadPreviewed } from '../../events/downloads/download_previewed.js'
import { DownloadStarted } from '../../events/downloads/download_started.js'
import { PreviewDownload } from '../../events/downloads/preview_download.js'
import { StartDownload } from '../../events/downloads/start_download.js'
import { Account } from '../../models/account.js'
import { AttemptState } from '../../models/attempt_states.js'
import { Download } from '../../models/download.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'

/** The size a link the fixtures don't hold is read as: a small PDF. */
const READ_SIZE = 1_200_000

/**
 * The answers of a `MockApplicationContext` to the Downloads managers New
 * download triggers, as the background gives them, from the story's vault
 * and the fixtures' previews: `PreviewDownload` gets the fixture of its
 * link, else a ready PDF; `StartDownload` starts the download in the vault.
 * Both answer `NoAccount` when no account is connected (DL-15).
 *
 * @example
 * new DownloadsAnswers({ context, previews: fixtures.previews }).register()
 */
export class DownloadsAnswers {
  /** @type {import('./mock_application_context.js').MockApplicationContext} */
  #context
  /** @type {Record<string, import('../../downloads/preview.js').PreviewRecord>} */
  #previews

  /**
   * @param {object} options
   * @param {import('./mock_application_context.js').MockApplicationContext} options.context
   * @param {Record<string, import('../../downloads/preview.js').PreviewRecord>} options.previews by URL
   */
  constructor ({ context, previews }) {
    this.#context = context
    this.#previews = previews
  }

  /** Sets the context's answers to `PreviewDownload` and `StartDownload`. */
  register () {
    this.#context.answer(PreviewDownload, event => this.#preview(event))
    this.#context.answer(StartDownload, event => this.#start(event))
  }

  /**
   * @param {PreviewDownload} event
   * @returns {Promise<DownloadPreviewed | NoAccount>}
   */
  async #preview (event) {
    if (await Account.current() === null) return this.#context.replyTo(event, NoAccount)

    const preview = this.#previews[event.link] ?? await DownloadsAnswers.#readyPreviewOf(event.link)
    return this.#context.replyTo(event, DownloadPreviewed, { preview })
  }

  /**
   * @param {string} link
   * @returns {Promise<import('../../downloads/preview.js').PreviewRecord>} a PDF with nothing to check, in the folder
   *   its configuration proposes
   */
  static async #readyPreviewOf (link) {
    const { hostname, documentName } = new DocumentUrl(link)
    const { folderPath } = await DownloadConfiguration.forLink(link)
    return {
      url: link,
      site: hostname,
      format: 'pdf',
      title: null,
      fileName: null,
      author: null,
      size: READ_SIZE,
      pages: null,
      name: documentName,
      folderPath,
      checks: []
    }
  }

  /**
   * Starts it as `Download.start` does: kept, failed with `NO_ACCOUNT`, when no account is connected.
   *
   * @param {StartDownload} event
   * @returns {Promise<DownloadStarted | NoAccount>}
   */
  async #start (event) {
    const { link, name, folderPath } = event
    const download = await Download.start({ link, name, folderPath })
    const attempt = await download.latestAttempt()
    if (attempt.state === AttemptState.FAILED) return this.#context.replyTo(event, NoAccount)

    return this.#context.replyTo(event, DownloadStarted, { download: download.toObject(), attempt: attempt.toObject() })
  }
}
