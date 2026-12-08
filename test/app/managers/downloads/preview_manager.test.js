import { IDBFactory } from 'fake-indexeddb'

import { NoAccount } from '../../../../src/app/events/account/no_account.js'
import { DownloadPreviewed } from '../../../../src/app/events/downloads/download_previewed.js'
import { PreviewDownload } from '../../../../src/app/events/downloads/preview_download.js'
import { PreviewManager } from '../../../../src/app/managers/downloads/preview_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { DocFile } from '../../../../src/lib/files/index.js'
import { aFileOf } from '../../../support/files.js'
import { EventFailed, EventRejected, INTERNAL_REASON } from '../../../../src/lib/events/index.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { EventBroadcaster, EventRouter, MessageClient } from '../../../../src/lib/messaging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { NetworkError, SiteRefusedError, TransferError } from '../../../../src/lib/transfer/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'
import { FakeTransferHost } from '../../../support/transfer/fake_transfer_host.js'

const SITE = 'site.example'
const NAME = 'report-fixture'
const LINK = `https://${SITE}/private/${NAME}.pdf`

const connectAccount = () => Account.connect({ cloudAccountId: 'auth0|reader-fixture', email: 'reader@example.com' })

// A background with its logs and broadcaster, a router listening for the manager's trigger, and a popup's client.
function aBackground (transfers) {
  const browser = new FakeBrowser()
  const background = browser.background()
  const popup = browser.page('action/index.html')
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  const broadcaster = new EventBroadcaster({ runtime: background, logger })
  const router = new EventRouter({ runtime: background, logger })
  router.handle(PreviewDownload.definition.name, (message, context) => {
    return new PreviewManager({ broadcaster, logger, services: { transfers } }).handle(message, context)
  })
  router.listen()
  const client = new MessageClient({ runtime: popup, sender: 'popup', logger })
  return { store, popup, client }
}

// Every log line, its text and its context.
const logged = store => store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`)

describe('PreviewManager', () => {
  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'accounts', 'downloadConfigurations']
    BaseModel.useDatabase(await Database.open({ version: 1, stores, indexedDB: new IDBFactory() }))
  })

  describe('.trigger', () => {
    test("replies with a DownloadPreviewed carrying the link's preview", async () => {
      await connectAccount()
      const transfers = new FakeTransferHost({ size: 2048 })
      const { client } = aBackground(transfers)

      const reply = await PreviewManager.trigger(client, { link: LINK })

      expect(reply).toBeInstanceOf(DownloadPreviewed)
      expect(reply.preview).toMatchObject({ url: LINK, site: SITE, format: 'pdf', size: 2048, name: NAME, folderPath: '/YoLeo', checks: [] })
    })

    test('replies with the checks, a blocking one included', async () => {
      await connectAccount()
      const transfers = new FakeTransferHost({ error: new SiteRefusedError('refused', { status: 404 }) })
      const { client } = aBackground(transfers)

      const reply = await PreviewManager.trigger(client, { link: LINK })

      expect(reply).toBeInstanceOf(DownloadPreviewed)
      expect(reply.preview.checks).toEqual([{ kind: 'unreadable', status: 404 }])
    })

    test('replies with a NoAccount, fetching nothing, when no account is connected (DL-15)', async () => {
      const transfers = new FakeTransferHost()
      const { client } = aBackground(transfers)

      const reply = await PreviewManager.trigger(client, { link: LINK })

      expect(reply).toBeInstanceOf(NoAccount)
      expect(transfers.downloads).toEqual([])
    })

    test('replies with an EventFailed, having released the file, when the host fails unexpectedly', async () => {
      await connectAccount()
      const transfers = new FakeTransferHost({ parseError: new TransferError('job holds no file') })
      const { client } = aBackground(transfers)

      const reply = await PreviewManager.trigger(client, { link: LINK })

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply.reason).toBe(INTERNAL_REASON)
      expect(transfers.releases).toEqual([transfers.downloads[0].jobId])
    })

    test('resolves with an EventRejected from the page, sending nothing, for a link that is not a web address', async () => {
      const { client, popup } = aBackground(new FakeTransferHost())

      const reply = await PreviewManager.trigger(client, { link: 'not a web address' })

      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply.validationErrors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'link', rule: 'linkIsAWebAddress' }])
      expect(popup.sentMessages).toEqual([])
    })

    test('logs neither the link, nor the name, nor the site, whatever the outcome (SE-5)', async () => {
      const lines = []
      const previewWith = async (transfers) => {
        const { client, store } = aBackground(transfers)
        await PreviewManager.trigger(client, { link: LINK })
        lines.push(...logged(store))
      }

      await previewWith(new FakeTransferHost())
      await connectAccount()
      await previewWith(new FakeTransferHost({ parsed: aFileOf(DocFile) }))
      await previewWith(new FakeTransferHost({ error: new NetworkError('no answer') }))
      await previewWith(new FakeTransferHost({ parseError: new TransferError('job holds no file') }))

      expect(lines.length).toBeGreaterThan(0)
      lines.forEach(line => {
        expect(line).not.toContain(SITE)
        expect(line).not.toContain(NAME)
      })
    })
  })
})
