/** @jest-environment node */
import { jest } from '@jest/globals'
import { Downloader, HeldFile, SiteRefusedError, TransferError, TransferHost, Uploader } from '../../../src/lib/transfer/index.js'
import { FileParser, ParsedFile } from '../../../src/lib/files/index.js'
import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'
import { FakeSite, FILE_LINK } from '../../support/transfer/fake_site.js'

const FOLDER_PATH = '/YoLeo/Papers'
const NAME = 'Attention is all you need'
const PDF = { 'content-type': 'application/pdf', 'content-length': '16' }
const CHUNKS = ['%PDF-1.7', ' fixture']
const RESUMABLE = { ...PDF, etag: '"v1"' }

// A host fetching from `site` and sending to `cloud`, with the store of its logs.
function aHost ({ site = new FakeSite({ headers: PDF, chunks: CHUNKS }), fetch = site.fetch, cloud = new FakeCloud() } = {}) {
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  const connect = jest.fn(() => FakeApi.connect({ logger, cloud }))
  const host = new TransferHost({
    downloader: new Downloader({ fetch, logger }),
    parser: new FileParser(),
    uploader: new Uploader({ logger }),
    connect,
    logger
  })
  return { host, site, cloud, connect, store }
}

// Lets a download reach the read it waits on.
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('TransferHost', () => {
  describe('#download', () => {
    test('resolves with the file held, its size and type', async () => {
      const { host } = aHost()

      const file = await host.download('job-1', FILE_LINK)

      expect(file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
    })

    test('passes on the Downloader\'s progress', async () => {
      const { host } = aHost()
      const onProgress = jest.fn()

      await host.download('job-1', FILE_LINK, { onProgress })

      expect(onProgress.mock.calls).toEqual([[{ done: 8, total: 16 }], [{ done: 16, total: 16 }]])
    })

    test('passes the size limit to the Downloader', async () => {
      const { host } = aHost()

      await expect(host.download('job-1', FILE_LINK, { maxBytes: 10 })).rejects.toMatchObject({ size: 16, limit: 10 })
    })

    test('rejects with a TransferError when the job already holds a file, and keeps it', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)

      await expect(host.download('job-1', FILE_LINK)).rejects.toBeInstanceOf(TransferError)
      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
    })

    test('rejects with a TransferError when the job is already downloading a file', async () => {
      const { host, site } = aHost({ site: new FakeSite({ headers: PDF, chunks: CHUNKS, stallAfter: 1 }) })
      const controller = new AbortController()
      const first = host.download('job-1', FILE_LINK, { signal: controller.signal })
      await aMoment()

      await expect(host.download('job-1', FILE_LINK)).rejects.toBeInstanceOf(TransferError)
      expect(site.requests).toHaveLength(1)
      controller.abort()
      await expect(first).rejects.toThrow()
    })

    test('stops when the signal aborts, rejecting with its reason, and holds no file', async () => {
      const site = new FakeSite({ headers: PDF, chunks: CHUNKS, stallAfter: 1 })
      const { host } = aHost({ site })
      const controller = new AbortController()
      const reason = new Error('the user paused')
      const download = host.download('job-1', FILE_LINK, { signal: controller.signal })
      await aMoment()

      controller.abort(reason)

      await expect(download).rejects.toBe(reason)
      expect(site.stopped).toBe(true)
      await expect(host.parse('job-1')).rejects.toBeInstanceOf(TransferError)
    })

    describe('after its signal stopped it', () => {
      // A host whose download of job-1 was stopped after its first chunk, from a site that continues.
      async function aStoppedHost ({ toRange = 'rest' } = {}) {
        const site = new FakeSite({ headers: RESUMABLE, chunks: CHUNKS, toRange })
        const hosted = aHost({ site })
        const controller = new AbortController()
        await hosted.host.download('job-1', FILE_LINK, { signal: controller.signal, onProgress: () => controller.abort() }).catch(() => {})
        return hosted
      }

      test('continues from the bytes kept with resume', async () => {
        const { host, site } = await aStoppedHost()
        const onProgress = jest.fn()

        const file = await host.download('job-1', FILE_LINK, { resume: true, onProgress })

        expect(file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
        expect(new Headers(site.requests[1].headers).get('range')).toBe('bytes=8-')
        expect(onProgress.mock.calls).toEqual([[{ done: 16, total: 16 }]])
      })

      test('holds the whole file once continued', async () => {
        const { host, cloud } = await aStoppedHost()

        await host.download('job-1', FILE_LINK, { resume: true })

        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
        expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
      })

      test('fetches the file from the start with resume, when the site does not allow continuing', async () => {
        const { host, cloud } = await aStoppedHost({ toRange: 'whole' })

        await host.download('job-1', FILE_LINK, { resume: true })

        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
        expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
      })

      test('drops the bytes kept and fetches the file from the start without resume', async () => {
        const { host, site } = await aStoppedHost()

        await host.download('job-1', FILE_LINK)

        expect(new Headers(site.requests[1].headers).has('range')).toBe(false)
      })

      test('keeps them again when stopped again', async () => {
        const { host, site } = await aStoppedHost()
        const controller = new AbortController()
        await host.download('job-1', FILE_LINK, { resume: true, signal: controller.signal, onProgress: () => controller.abort() }).catch(() => {})

        await host.download('job-1', FILE_LINK, { resume: true })

        expect(new Headers(site.requests[2].headers).get('range')).toBe('bytes=16-')
      })
    })

    test('fetches the file from the start with resume when nothing is kept', async () => {
      const { host, site } = aHost()

      const file = await host.download('job-1', FILE_LINK, { resume: true })

      expect(file.size).toBe(16)
      expect(new Headers(site.requests[0].headers).has('range')).toBe(false)
    })

    test('keeps nothing when the download fails', async () => {
      const { host } = aHost({ site: new FakeSite({ headers: RESUMABLE, chunks: CHUNKS, failAfter: 1 }) })

      await expect(host.download('job-1', FILE_LINK)).rejects.toThrow()

      expect(() => host.release('job-1')).toThrow(TransferError)
    })

    test('rejects with the Downloader\'s error, and holds nothing', async () => {
      const { host } = aHost({ site: new FakeSite({ status: 404 }) })

      await expect(host.download('job-1', FILE_LINK)).rejects.toMatchObject({ constructor: SiteRefusedError, status: 404 })
      expect(() => host.release('job-1')).toThrow(TransferError)
    })

    test('never logs the link', async () => {
      const { host, store } = aHost({ site: new FakeSite({ status: 404 }) })
      await expect(host.download('job-1', FILE_LINK)).rejects.toThrow()

      expect(store.list().length).toBeGreaterThan(0)
      expect(JSON.stringify(store.list())).not.toContain(FILE_LINK)
    })
  })

  describe('#parse', () => {
    test('resolves with what that job\'s file is', async () => {
      const sites = [new FakeSite({ chunks: ['%PDF-1.7 fixture'] }), new FakeSite({ chunks: ['<!DOCTYPE html><title>Sign in</title>'] })]
      const { host } = aHost({ fetch: (url, init) => sites.shift().fetch(url, init) })
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      await expect(host.parse('job-1')).resolves.toEqual(new ParsedFile({ format: 'pdf', supported: true }))
      await expect(host.parse('job-2')).resolves.toEqual(new ParsedFile({ format: 'html', supported: false }))
    })

    test('keeps the file for the job', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)

      await host.parse('job-1')

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
    })

    test('rejects with a TransferError for a job holding no file', async () => {
      const { host } = aHost()

      await expect(host.parse('job-1')).rejects.toBeInstanceOf(TransferError)
    })

    test('rejects with a TransferError for a job whose file was released', async () => {
      const { host } = aHost()
      await host.download('job-1', FILE_LINK)
      host.release('job-1')

      await expect(host.parse('job-1')).rejects.toBeInstanceOf(TransferError)
    })
  })

  describe('#upload', () => {
    test('sends that job\'s file and resolves with the new document\'s id', async () => {
      const sites = [new FakeSite({ chunks: ['%PDF-1.7 first'] }), new FakeSite({ chunks: ['%PDF-2.0 other'] })]
      const { host, cloud } = aHost({ fetch: (url, init) => sites.shift().fetch(url, init) })
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      const documentId = await host.upload('job-2', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.documents).toEqual([expect.objectContaining({ id: documentId, name: NAME })])
      expect(await cloud.documents[0].file.text()).toBe('%PDF-2.0 other')
    })

    test.each([
      ['with parameters', { 'content-type': 'application/pdf; qs=0.001' }],
      ['wrong', { 'content-type': 'application/octet-stream' }],
      ['missing', {}]
    ])('sends a PDF as application/pdf when the site\'s type is %s', async (_, headers) => {
      const { host, cloud } = aHost({ site: new FakeSite({ headers, chunks: CHUNKS }) })
      await host.download('job-1', FILE_LINK)

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.documents[0].file.type).toBe('application/pdf')
      expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
    })

    test('sends an EPUB as application/epub+zip', async () => {
      const { host, cloud } = aHost({ site: new FakeSite({ headers: { 'content-type': 'binary/octet-stream' }, chunks: ['PK\x03\x04 fixture'] }) })
      await host.download('job-1', FILE_LINK)

      await host.upload('job-1', { accountId: cloud.accountId, format: 'epub', folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.documents[0].file.type).toBe('application/epub+zip')
    })

    test('passes on the Uploader\'s progress', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)
      const onProgress = jest.fn()

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME, onProgress })

      expect(onProgress.mock.calls.at(-1)).toEqual([{ done: 16, total: 16 }])
    })

    test('rejects with a TransferError for a job holding no file', async () => {
      const { host, cloud, connect } = aHost()

      await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(TransferError)
      expect(connect).not.toHaveBeenCalled()
    })

    test('connects once and reuses the account', async () => {
      const { host, cloud, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      await host.upload('job-2', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(1)
    })

    test('connects again after the connection failed', async () => {
      const { host, cloud, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      cloud.goOffline()
      await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(FakeApi.NetworkError)
      cloud.goOnline()

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(2)
      expect(cloud.documents).toHaveLength(1)
    })

    test('connects again after the account was lost', async () => {
      const { host, cloud, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      cloud.failNext('Folder#upload', new FakeApi.AccessLostError('signed out', { reason: 'signed-out' }))
      await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(FakeApi.AccessLostError)

      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(2)
    })

    describe('the account check', () => {
      const OTHER_ACCOUNT_ID = 'other-account-id-fixture'

      test('sends the file when the account is the one expected', async () => {
        const { host, cloud } = aHost()
        await host.download('job-1', FILE_LINK)

        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

        expect(cloud.documents).toHaveLength(1)
      })

      test('rejects with an AccessLostError when the account is not the one expected, and sends nothing', async () => {
        const { host, cloud } = aHost()
        await host.download('job-1', FILE_LINK)

        await expect(host.upload('job-1', { accountId: OTHER_ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME }))
          .rejects.toMatchObject({ constructor: BaseApi.AccessLostError, reason: 'another-account' })
        expect(cloud.documents).toEqual([])
      })

      test('checks the account kept from an earlier upload again', async () => {
        const { host, cloud, connect } = aHost()
        await host.download('job-1', FILE_LINK)
        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

        await expect(host.upload('job-1', { accountId: OTHER_ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME }))
          .rejects.toMatchObject({ reason: 'another-account' })
        expect(connect).toHaveBeenCalledTimes(1)
        expect(cloud.documents).toHaveLength(1)
      })

      test('rejects with the cloud\'s AccessLostError, and sends nothing, when the browser signed in to another account after the account was kept', async () => {
        const { host, cloud } = aHost()
        await host.download('job-1', FILE_LINK)
        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
        const switched = new FakeApi.AccessLostError('another account', { reason: 'another-account' })
        cloud.failNext('Account#checkConnectivity', switched)

        await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toBe(switched)
        expect(cloud.documents).toHaveLength(1)
      })

      test('connects again after the browser was found signed in to another account', async () => {
        const { host, cloud, connect } = aHost()
        await host.download('job-1', FILE_LINK)
        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
        cloud.failNext('Account#checkConnectivity', new FakeApi.AccessLostError('another account', { reason: 'another-account' }))
        await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toThrow()

        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

        expect(connect).toHaveBeenCalledTimes(2)
        expect(cloud.documents).toHaveLength(2)
      })

      test('connects again after another account was found', async () => {
        const { host, cloud, connect } = aHost()
        await host.download('job-1', FILE_LINK)
        await expect(host.upload('job-1', { accountId: OTHER_ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toThrow()

        await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })

        expect(connect).toHaveBeenCalledTimes(2)
        expect(cloud.documents).toHaveLength(1)
      })

      test('logs neither account id', async () => {
        const { host, cloud, store } = aHost()
        await host.download('job-1', FILE_LINK)
        await expect(host.upload('job-1', { accountId: OTHER_ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toThrow()

        const logged = JSON.stringify(store.list())
        expect(logged).not.toContain(OTHER_ACCOUNT_ID)
        expect(logged).not.toContain(cloud.accountId)
      })
    })

    test('never logs the folder path or the name', async () => {
      const { host, cloud, store } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      cloud.failNext('Folder#upload', new FakeApi.NetworkError('the cloud did not answer'))
      await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toThrow()

      const logged = JSON.stringify(store.list())
      expect(logged).not.toContain('YoLeo/Papers')
      expect(logged).not.toContain(NAME)
    })
  })

  describe('#release', () => {
    test('drops the job\'s file', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)

      host.release('job-1')

      await expect(host.upload('job-1', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(TransferError)
    })

    test('keeps the other jobs\' files', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      host.release('job-1')

      await host.upload('job-2', { accountId: cloud.accountId, format: 'pdf', folderPath: FOLDER_PATH, name: NAME })
      expect(cloud.documents).toHaveLength(1)
    })

    test('drops what the job\'s stopped download kept, so resuming fetches the file from the start', async () => {
      const { host, site } = aHost({ site: new FakeSite({ headers: RESUMABLE, chunks: CHUNKS, toRange: 'rest' }) })
      const controller = new AbortController()
      await host.download('job-1', FILE_LINK, { signal: controller.signal, onProgress: () => controller.abort() }).catch(() => {})

      host.release('job-1')

      await host.download('job-1', FILE_LINK, { resume: true })
      expect(new Headers(site.requests[1].headers).has('range')).toBe(false)
    })

    test('throws a TransferError for a job holding no file, nor part of one', () => {
      const { host } = aHost()

      expect(() => host.release('job-1')).toThrow(TransferError)
    })
  })
})
