import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { Preview } from '../../../src/app/downloads/preview.js'
import { Download } from '../../../src/app/models/download.js'
import { DownloadConfiguration } from '../../../src/app/models/download_configuration.js'
import { DocFile, EmptyFile, HtmlFile } from '../../../src/lib/files/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { WebApi } from '../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { Database } from '../../../src/lib/storage/index.js'
import { FileTooLargeError, NetworkError, SiteRefusedError, TransferError } from '../../../src/lib/transfer/index.js'
import { FakeTransferHost } from '../../support/transfer/fake_transfer_host.js'
import { aFileOf } from '../../support/files.js'

const SITE = 'site.example'
const LINK = `https://${SITE}/private/report-fixture.pdf`
const PLAIN_LINK = `http://${SITE}/private/report-fixture.pdf`
const SIZE = 2_000_000

const checksOf = preview => preview.toObject().checks
const kindsOf = preview => checksOf(preview).map(({ kind }) => kind)

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

/** Saves a configuration for the site, with `sizeLimit`. */
async function siteConfiguration ({ sizeLimit = null, folderPath = '/Reports' } = {}) {
  const configuration = new DownloadConfiguration({ kind: 'site', site: SITE, folderPath, sizeLimit })
  await configuration.save()
  return configuration
}

/** Saves a download of `link` whose latest attempt reached the reMarkable at `finishedAt`. */
async function sentBefore (link, { finishedAt = '2026-11-12T10:00:00.000Z', folderPath = '/Archive' } = {}) {
  const download = await Download.start({ link, folderPath })
  const attempt = await download.latestAttempt()
  attempt.state = 'onYourRemarkable'
  attempt.finishedAt = finishedAt
  await attempt.save()
  download.state = 'onYourRemarkable'
  await download.save()
}

describe('Preview', () => {
  const onLine = Object.getOwnPropertyDescriptor(navigator, 'onLine')
  const setOnLine = (value) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'accounts', 'downloadConfigurations']
    BaseModel.useDatabase(await Database.open({ version: 1, stores, indexedDB: new IDBFactory() }))
    // Downloads and attempts publish their events as they are saved.
    BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
    setOnLine(true)
  })

  afterAll(() => {
    if (onLine === undefined) delete navigator.onLine
    else Object.defineProperty(navigator, 'onLine', onLine)
  })

  describe('.read', () => {
    test('reads a PDF: its format and size, the name from the link and the default folder, with no checks', async () => {
      const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ size: SIZE }) })

      expect(preview.toObject()).toEqual({
        url: LINK,
        site: SITE,
        format: 'pdf',
        title: null,
        fileName: null,
        author: null,
        size: SIZE,
        pages: null,
        name: 'report-fixture',
        folderPath: '/YoLeo',
        checks: []
      })
    })

    test("proposes the folder of the site's configuration", async () => {
      await siteConfiguration({ folderPath: '/Reports' })

      const preview = await Preview.read(LINK, { transfers: new FakeTransferHost() })

      expect(preview.toObject().folderPath).toBe('/Reports')
    })

    test("fetches up to the cloud's limit, whatever the configuration's, under a preview id of its own", async () => {
      await siteConfiguration({ sizeLimit: 1000 })
      const transfers = new FakeTransferHost()

      await Preview.read(LINK, { transfers })

      expect(transfers.downloads).toEqual([expect.objectContaining({ link: LINK, maxBytes: WebApi.FILE_SIZE_LIMIT })])
      expect(transfers.downloads[0].jobId).toMatch(/^preview-/)
    })

    test('gives each preview an id of its own', async () => {
      const transfers = new FakeTransferHost()

      await Preview.read(LINK, { transfers })
      await Preview.read(LINK, { transfers })

      expect(new Set(transfers.downloads.map(({ jobId }) => jobId)).size).toBe(2)
    })

    describe('releases the file', () => {
      test('once it is read', async () => {
        const transfers = new FakeTransferHost()

        await Preview.read(LINK, { transfers })

        expect(transfers.parses).toEqual([transfers.downloads[0].jobId])
        expect(transfers.releases).toEqual([transfers.downloads[0].jobId])
      })

      test('when it is a format YoLeo cannot send', async () => {
        const transfers = new FakeTransferHost({ parsed: aFileOf(DocFile) })

        await Preview.read(LINK, { transfers })

        expect(transfers.releases).toEqual([transfers.downloads[0].jobId])
      })

      test('when parsing it throws, rejecting with what it threw', async () => {
        const failure = new TransferError('job holds no file')
        const transfers = new FakeTransferHost({ parseError: failure })

        expect(await rejectionOf(Preview.read(LINK, { transfers }))).toBe(failure)
        expect(transfers.releases).toEqual([transfers.downloads[0].jobId])
      })

      test('never when the fetch failed: the host holds nothing', async () => {
        const transfers = new FakeTransferHost({ error: new SiteRefusedError('refused', { status: 404 }) })

        await Preview.read(LINK, { transfers })

        expect(transfers.parses).toEqual([])
        expect(transfers.releases).toEqual([])
      })
    })

    test('rejects with what the host throws besides a failed fetch: a bug', async () => {
      const failure = new TransferError('job already has a file')

      expect(await rejectionOf(Preview.read(LINK, { transfers: new FakeTransferHost({ error: failure }) }))).toBe(failure)
    })

    describe('checks', () => {
      test('unreadable, with the status, when the site refuses the file', async () => {
        const transfers = new FakeTransferHost({ error: new SiteRefusedError('refused', { status: 404 }) })

        const preview = await Preview.read(LINK, { transfers })

        expect(checksOf(preview)).toEqual([{ kind: 'unreadable', status: 404 }])
        expect(preview.toObject()).toMatchObject({ format: null, size: null })
      })

      test('unreadable, with no status, when the site does not answer or YoLeo has no access to it', async () => {
        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ error: new NetworkError('no answer') }) })

        expect(checksOf(preview)).toEqual([{ kind: 'unreadable', status: null }])
      })

      test('offline, with the site, when the browser has no connection', async () => {
        setOnLine(false)

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ error: new NetworkError('no answer') }) })

        expect(checksOf(preview)).toEqual([{ kind: 'offline', site: SITE }])
      })

      test.each([
        ['html', HtmlFile],
        ['empty', EmptyFile]
      ])('webPage when the site sends a page or nothing: %s', async (format, Kind) => {
        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ parsed: aFileOf(Kind) }) })

        expect(checksOf(preview)).toEqual([{ kind: 'webPage' }])
        expect(preview.toObject().format).toBe(format)
      })

      test('unsupportedFormat, with the format, for one the reMarkable cannot open (DL-3)', async () => {
        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ parsed: aFileOf(DocFile) }) })

        expect(checksOf(preview)).toEqual([{ kind: 'unsupportedFormat', format: 'doc' }])
      })

      test("overSizeLimit, with the size, the limit and the configuration's site, over the configuration's limit (DL-14)", async () => {
        await siteConfiguration({ sizeLimit: SIZE - 1 })

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ size: SIZE }) })

        expect(checksOf(preview)).toEqual([{ kind: 'overSizeLimit', size: SIZE, limit: SIZE - 1, site: SITE }])
      })

      test("overSizeLimit with no site over the default's limit", async () => {
        const configuration = await DownloadConfiguration.default()
        configuration.sizeLimit = SIZE - 1
        await configuration.save()

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ size: SIZE }) })

        expect(checksOf(preview)).toEqual([{ kind: 'overSizeLimit', size: SIZE, limit: SIZE - 1, site: null }])
      })

      test('none at the limit', async () => {
        await siteConfiguration({ sizeLimit: SIZE })

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ size: SIZE }) })

        expect(checksOf(preview)).toEqual([])
      })

      test("overCloudLimit, with the size and the limit, over the cloud's (DL-18)", async () => {
        const size = WebApi.FILE_SIZE_LIMIT + 1
        const error = new FileTooLargeError('too large', { size, limit: WebApi.FILE_SIZE_LIMIT })

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost({ error }) })

        expect(checksOf(preview)).toEqual([{ kind: 'overCloudLimit', size, limit: WebApi.FILE_SIZE_LIMIT }])
        expect(preview.toObject().size).toBe(size)
      })

      test('sentBefore, with when and where to, when the link reached the reMarkable before (DL-6)', async () => {
        await sentBefore(LINK, { finishedAt: '2026-11-12T10:00:00.000Z', folderPath: '/Archive' })

        const preview = await Preview.read(LINK, { transfers: new FakeTransferHost() })

        expect(checksOf(preview)).toEqual([{ kind: 'sentBefore', sentAt: '2026-11-12T10:00:00.000Z', folderPath: '/Archive' }])
      })

      test('plainHttp for an http link', async () => {
        const preview = await Preview.read(PLAIN_LINK, { transfers: new FakeTransferHost() })

        expect(checksOf(preview)).toEqual([{ kind: 'plainHttp' }])
      })

      test('several, in the view\'s order', async () => {
        await siteConfiguration({ sizeLimit: SIZE - 1 })
        await sentBefore(PLAIN_LINK)

        const preview = await Preview.read(PLAIN_LINK, { transfers: new FakeTransferHost({ size: SIZE }) })

        expect(kindsOf(preview)).toEqual(['overSizeLimit', 'sentBefore', 'plainHttp'])
      })

      test('a blocking one first, with the warnings after it', async () => {
        await sentBefore(PLAIN_LINK)
        const transfers = new FakeTransferHost({ error: new SiteRefusedError('refused', { status: 403 }) })

        const preview = await Preview.read(PLAIN_LINK, { transfers })

        expect(kindsOf(preview)).toEqual(['unreadable', 'sentBefore', 'plainHttp'])
      })
    })
  })
})
