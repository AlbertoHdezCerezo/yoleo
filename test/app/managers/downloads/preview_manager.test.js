import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'

import { PreviewManager } from '../../../../src/app/managers/downloads/preview_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { NoAccountError } from '../../../../src/app/models/errors.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { Downloader, TransferHost } from '../../../../src/lib/transfer/index.js'
import { FakeSite, FILE_LINK } from '../../../support/transfer/fake_site.js'

const SITE = 'site.example'
const NAME = 'report-fixture'
const PDF = { 'content-type': 'application/pdf', 'content-length': '16' }
const CHUNKS = ['%PDF-1.7', ' fixture']

const connectAccount = () => Account.connect({ cloudAccountId: 'auth0|reader-fixture' })

// The page's fetch, answered by `site`, as `TransferHost.instantiate()` reads it.
const servedBy = (site) => jest.spyOn(globalThis, 'fetch').mockImplementation(site.fetch)

describe('PreviewManager', () => {
  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'accounts', 'downloadConfigurations']
    BaseModel.useDatabase(await Database.open({ version: 1, stores, indexedDB: new IDBFactory() }))
  })

  afterEach(() => jest.restoreAllMocks())

  describe('.call', () => {
    test("resolves with the link's preview, its file read from the site through the page's own host", async () => {
      await connectAccount()
      const site = new FakeSite({ headers: PDF, chunks: CHUNKS })
      servedBy(site)

      const preview = await PreviewManager.call(FILE_LINK)

      expect(preview.toObject()).toMatchObject({ url: FILE_LINK, site: SITE, format: 'pdf', size: 16, name: NAME, folderPath: '/YoLeo', checks: [] })
      expect(site.requests.map(({ url }) => url)).toEqual([FILE_LINK])
    })

    test('resolves with the checks, a blocking one included', async () => {
      await connectAccount()
      servedBy(new FakeSite({ status: 404 }))

      const preview = await PreviewManager.call(FILE_LINK)

      expect(preview.toObject().checks).toEqual([{ kind: 'unreadable', status: 404 }])
    })

    test('rejects with a NoAccountError, fetching nothing, when no account is connected (DL-15)', async () => {
      const site = new FakeSite({ headers: PDF, chunks: CHUNKS })
      servedBy(site)

      await expect(PreviewManager.call(FILE_LINK)).rejects.toBeInstanceOf(NoAccountError)
      expect(site.requests).toEqual([])
    })

    test('reads the file through the transfer host given', async () => {
      await connectAccount()
      const site = new FakeSite({ headers: PDF, chunks: CHUNKS })
      const logger = new Logger({ store: new MemoryLogStore() })
      const transfers = new TransferHost({ downloader: new Downloader({ fetch: site.fetch, logger }), logger })

      const preview = await PreviewManager.call(FILE_LINK, { transfers })

      expect(preview.toObject().size).toBe(16)
      expect(site.requests).toHaveLength(1)
    })

    test('logs neither the link, nor the name, nor the site, whatever the outcome (SE-5)', async () => {
      await connectAccount()
      const store = new MemoryLogStore()
      const logger = new Logger({ store })
      const previewFrom = (site) => PreviewManager.call(FILE_LINK, { transfers: new TransferHost({ downloader: new Downloader({ fetch: site.fetch, logger }), logger }) })

      await previewFrom(new FakeSite({ headers: PDF, chunks: CHUNKS }))
      await previewFrom(new FakeSite({ status: 404 }))
      await previewFrom(new FakeSite({ unreachable: true }))

      const logged = JSON.stringify(store.list())
      expect(store.list().length).toBeGreaterThan(0)
      expect(logged).not.toContain(SITE)
      expect(logged).not.toContain(NAME)
    })
  })
})
