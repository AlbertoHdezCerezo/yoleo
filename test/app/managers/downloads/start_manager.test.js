import { IDBFactory } from 'fake-indexeddb'

import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'
import { JobQueued } from '../../../../src/app/events/jobs/job_queued.js'
import { StartManager } from '../../../../src/app/managers/downloads/start_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { Attempt } from '../../../../src/app/models/attempt.js'
import { DATABASE_STORES } from '../../../../src/app/models/database_schema.js'
import { Download } from '../../../../src/app/models/download.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { Job } from '../../../../src/app/models/job.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { MessageClient } from '../../../../src/lib/messaging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'

const SITE = 'site.example'
const NAME = 'report-fixture'
const LINK = `https://${SITE}/private/${NAME}.pdf`
const CLOUD_ACCOUNT_ID = 'auth0|reader-fixture'

const connectAccount = () => Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })

describe('StartManager', () => {
  let start, heard

  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
    const browser = new FakeBrowser()
    const logger = new Logger({ store: new MemoryLogStore() })
    // The popup starts it; the side panel hears the download change, and the background hears the job queued.
    const popup = new MessageClient({ runtime: browser.page('action/index.html'), sender: 'popup', logger })
    const sidePanel = new MessageClient({ runtime: browser.page('sidebar/index.html'), sender: 'sidePanel', logger })
    const background = new MessageClient({ runtime: browser.background(), sender: 'background', logger })
    heard = { changes: [], queued: [] }
    sidePanel.subscribe(DownloadChanged, event => heard.changes.push(event))
    background.subscribe(JobQueued, event => heard.queued.push(event))
    start = values => StartManager.call(popup, values)
  })

  describe('.call', () => {
    test('saves the download, its attempt and its job, pending in the fetch lane, and returns the download', async () => {
      await connectAccount()

      const started = await start({ link: LINK, name: 'Report', folderPath: '/Papers' })

      const [download] = await Download.search()
      const [attempt] = await Attempt.search()
      const [job] = await Job.search()
      expect(started).toBeInstanceOf(Download)
      expect(started.id).toBe(download.id)
      expect(download).toMatchObject({ link: LINK, name: 'Report', folderPath: '/Papers', state: 'queued' })
      expect(attempt).toMatchObject({ downloadId: download.id, number: 1, state: 'queued' })
      expect(job).toMatchObject({
        type: 'download',
        lane: 'fetch',
        status: 'pending',
        input: { attemptId: attempt.id, link: LINK, sizeLimit: null, acceptedFormats: null, accountId: CLOUD_ACCOUNT_ID, folderPath: '/Papers', name: 'Report' }
      })
    })

    test('tells the background the job is queued, and the other pages the download changed', async () => {
      await connectAccount()

      await start({ link: LINK })

      const [download] = await Download.search()
      const [attempt] = await Attempt.search()
      expect(heard.queued).toEqual([expect.any(JobQueued)])
      expect(heard.changes).toEqual([expect.any(DownloadChanged)])
      expect(heard.changes[0]).toMatchObject({ sender: 'popup', download: download.toObject(), attempt: attempt.toObject() })
    })

    test('gives the job the configuration in use for the link: its folder and limits', async () => {
      await connectAccount()
      await new DownloadConfiguration({ kind: 'site', site: SITE, folderPath: '/Reports', sizeLimit: 1000, acceptedFormats: ['pdf'] }).save()

      await start({ link: LINK })

      const [job] = await Job.search()
      expect(job.input).toMatchObject({ folderPath: '/Reports', sizeLimit: 1000, acceptedFormats: ['pdf'], name: NAME })
    })

    test("saves the folder as a new configuration for the link's site, with folderForSite", async () => {
      await connectAccount()

      await start({ link: LINK, folderPath: '/Papers', folderForSite: true })

      expect(await DownloadConfiguration.forSite(SITE)).toMatchObject({ kind: 'site', folderPath: '/Papers' })
      expect(await Attempt.search()).toEqual([expect.objectContaining({ folderPath: '/Papers', configuration: expect.objectContaining({ site: SITE }) })])
    })

    test("changes the folder of the site's configuration, with folderForSite", async () => {
      await connectAccount()
      const site = new DownloadConfiguration({ kind: 'site', site: SITE, folderPath: '/Reports', sizeLimit: 1000 })
      await site.save()

      await start({ link: LINK, folderPath: '/Papers', folderForSite: true })

      expect(await DownloadConfiguration.sites()).toEqual([expect.objectContaining({ id: site.id, folderPath: '/Papers', sizeLimit: 1000 })])
    })

    test("changes the default configuration's folder, with folderAsDefault", async () => {
      await connectAccount()

      await start({ link: LINK, folderPath: '/Papers', folderAsDefault: true })

      expect(await DownloadConfiguration.default()).toMatchObject({ folderPath: '/Papers' })
      expect(await DownloadConfiguration.sites()).toEqual([])
    })

    test('starts the download all the same when the model refuses the configuration', async () => {
      await connectAccount()

      const started = await start({ link: LINK, folderForSite: true, folderAsDefault: true })

      expect(started.errors).toEqual([])
      expect(await Job.search()).toHaveLength(1)
      expect(await DownloadConfiguration.sites()).toEqual([])
      expect(await DownloadConfiguration.default()).toMatchObject({ folderPath: '/YoLeo' })
    })

    test('keeps the download failed with NO_ACCOUNT, with no job, when no account is connected (DL-15)', async () => {
      const started = await start({ link: LINK })

      expect(started).toMatchObject({ state: 'failed' })
      expect(await started.latestAttempt()).toMatchObject({ jobId: null, failure: expect.objectContaining({ reason: 'NO_ACCOUNT' }) })
      expect(await Job.search()).toEqual([])
      expect(heard.queued).toEqual([])
      expect(heard.changes).toEqual([expect.objectContaining({ download: expect.objectContaining({ state: 'failed' }) })])
    })

    test('returns the download with the rule it breaks, saving and telling nothing', async () => {
      await connectAccount()

      const started = await start({ link: LINK, name: '  ' })

      expect(started.errors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'name', rule: 'nameIsNotBlank' }])
      expect(await Download.search()).toEqual([])
      expect(await Job.search()).toEqual([])
      expect(heard).toEqual({ changes: [], queued: [] })
    })
  })
})
