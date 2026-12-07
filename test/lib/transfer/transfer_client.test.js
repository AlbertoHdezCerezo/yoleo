/** @jest-environment node */
import { jest } from '@jest/globals'
import {
  Downloader,
  FileTooLargeError,
  HeldFile,
  NetworkError,
  SiteRefusedError,
  TransferClient,
  TransferError,
  TransferHost,
  Uploader
} from '../../../src/lib/transfer/index.js'
import * as WebApiErrors from '../../../src/lib/remarkable_cloud/web_api/errors.js'
import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { FakeOffscreen } from '../../support/browser/fake_offscreen.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'
import { FakeSite, FILE_LINK } from '../../support/transfer/fake_site.js'

const FOLDER_PATH = '/YoLeo/Papers'
const NAME = 'Attention is all you need'
const PDF = { 'content-type': 'application/pdf', 'content-length': '16' }
const CHUNKS = ['%PDF-1.7', ' fixture']
const UPLOAD = { folderPath: FOLDER_PATH, name: NAME }
const IDLE_MS = 30_000

// A host on `runtime`, fetching from `site` and sending to `cloud`.
function aHost (runtime, { site, cloud, logger }) {
  return new TransferHost({
    runtime,
    downloader: new Downloader({ fetch: site.fetch, logger }),
    uploader: new Uploader({ logger }),
    connect: () => FakeApi.connect({ logger, cloud }),
    logger
  })
}

// Chrome: a client in the background, its host in an offscreen document opened on demand.
function inAnOffscreenDocument ({ site, cloud }) {
  const logger = new Logger({ store: new MemoryLogStore() })
  const browser = new FakeBrowser()
  const offscreen = new FakeOffscreen(browser, { onOpen: (runtime) => aHost(runtime, { site, cloud, logger }).listen() })
  const client = new TransferClient({ runtime: browser.background(), offscreen, logger })
  return { client, offscreen }
}

// Firefox: a client given the host itself, in the same event page.
function inTheSameContext ({ site, cloud }) {
  const logger = new Logger({ store: new MemoryLogStore() })
  const background = new FakeBrowser().background()
  const client = new TransferClient({ host: aHost(background, { site, cloud, logger }), logger })
  return { client }
}

// A promise resolved by the first call of the function it gives.
function firstCall () {
  let called
  const promise = new Promise((resolve) => { called = resolve })
  return { promise, onProgress: (progress) => called(progress) }
}

describe('TransferClient', () => {
  // The offscreen document's idle close and the Downloader's idle timeout would outlive the specs.
  beforeEach(() => { jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] }) })
  afterEach(() => { jest.useRealTimers() })

  describe.each([
    ['in an offscreen document (Chrome)', inAnOffscreenDocument],
    ['in the same context (Firefox)', inTheSameContext]
  ])('with the host %s', (_where, aClient) => {
    // A client whose host fetches from `site` and sends to `cloud`.
    const setUp = ({ site = new FakeSite({ headers: PDF, chunks: CHUNKS }), cloud = new FakeCloud() } = {}) =>
      ({ ...aClient({ site, cloud }), site, cloud })

    describe('#download', () => {
      test('resolves with the held file, its size and type', async () => {
        const { client } = setUp()

        const file = await client.download('job-1', FILE_LINK)

        expect(file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
        expect(file).toBeInstanceOf(HeldFile)
      })

      test('passes the progress', async () => {
        const { client } = setUp()
        const onProgress = jest.fn()

        await client.download('job-1', FILE_LINK, { onProgress })

        expect(onProgress.mock.calls.map(([{ done, total }]) => ({ done, total }))).toEqual([
          { done: 8, total: 16 },
          { done: 16, total: 16 }
        ])
      })

      test('stops the download when its signal aborts, and rejects with its reason', async () => {
        const site = new FakeSite({ headers: PDF, chunks: CHUNKS, stallAfter: 1 })
        const { client } = setUp({ site })
        const controller = new AbortController()
        const reason = new Error('paused')
        const { promise: started, onProgress } = firstCall()
        const download = client.download('job-1', FILE_LINK, { signal: controller.signal, onProgress })
        await started

        controller.abort(reason)

        await expect(download).rejects.toBe(reason)
        expect(site.stopped).toBe(true)
        await expect(client.release('job-1')).rejects.toBeInstanceOf(TransferError)
      })

      test('rejects with the reason of a signal already aborted, without fetching', async () => {
        const { client, site } = setUp()
        const reason = new Error('cancelled')

        await expect(client.download('job-1', FILE_LINK, { signal: AbortSignal.abort(reason) })).rejects.toBe(reason)
        expect(site.requests).toEqual([])
      })

      test.each([
        ['SiteRefusedError, with its status', new FakeSite({ status: 404 }), {}, SiteRefusedError, { status: 404, retryable: false }],
        ['NetworkError, retryable', new FakeSite({ status: 503 }), {}, NetworkError, { retryable: true }],
        ['FileTooLargeError, with its size and limit', new FakeSite({ headers: PDF, chunks: CHUNKS }), { maxBytes: 10 }, FileTooLargeError, { size: 16, limit: 10, retryable: false }]
      ])('rejects with the Downloader\'s %s', async (_kind, site, options, ErrorClass, fields) => {
        const { client } = setUp({ site })

        const error = await client.download('job-1', FILE_LINK, options).catch((rejection) => rejection)

        expect(error).toBeInstanceOf(ErrorClass)
        expect(error).toMatchObject(fields)
      })
    })

    describe('#upload', () => {
      test('resolves with the new document\'s id', async () => {
        const { client, cloud } = setUp()
        await client.download('job-1', FILE_LINK)

        const documentId = await client.upload('job-1', UPLOAD)

        expect(cloud.documents).toEqual([expect.objectContaining({ id: documentId, name: NAME })])
        expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
      })

      test('passes the progress', async () => {
        const { client } = setUp()
        await client.download('job-1', FILE_LINK)
        const onProgress = jest.fn()

        await client.upload('job-1', { ...UPLOAD, onProgress })

        expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ done: 16, total: 16 }))
      })

      test('rejects with a TransferError for a job holding no file', async () => {
        const { client } = setUp()

        await expect(client.upload('job-1', UPLOAD)).rejects.toBeInstanceOf(TransferError)
      })

      test.each([
        ['AccessLostError, with its reason', new WebApiErrors.AccessLostError('signed out', { reason: 'signed-out' }), BaseApi.AccessLostError, { reason: 'signed-out', retryable: false }],
        ['NetworkError, retryable', new WebApiErrors.NetworkError('HTTP 503'), BaseApi.NetworkError, { retryable: true }],
        ['CloudRejectedError, with its code', new WebApiErrors.CloudRejectedError('refused', { code: 'VALIDATION_ERROR' }), BaseApi.CloudRejectedError, { code: 'VALIDATION_ERROR' }],
        ['FileTooLargeError, with its size and limit', new WebApiErrors.FileTooLargeError('too large', { size: 16, limit: 8 }), BaseApi.FileTooLargeError, { size: 16, limit: 8 }]
      ])('rejects with the cloud\'s %s, as the same class', async (_kind, thrown, Kind, fields) => {
        const { client, cloud } = setUp()
        await client.download('job-1', FILE_LINK)
        cloud.failNext('Folder#upload', thrown)

        const error = await client.upload('job-1', UPLOAD).catch((rejection) => rejection)

        expect(error).toBeInstanceOf(thrown.constructor)
        expect(error).toBeInstanceOf(Kind)
        expect(error).toMatchObject({ name: thrown.name, ...fields })
      })
    })

    describe('#release', () => {
      test('has the host drop the job\'s file', async () => {
        const { client } = setUp()
        await client.download('job-1', FILE_LINK)

        await client.release('job-1')

        await expect(client.upload('job-1', UPLOAD)).rejects.toBeInstanceOf(TransferError)
      })

      test('rejects with a TransferError for a job holding no file', async () => {
        const { client } = setUp()

        await expect(client.release('job-1')).rejects.toBeInstanceOf(TransferError)
      })
    })
  })

  describe('with the host in an offscreen document (Chrome)', () => {
    const setUp = ({ site = new FakeSite({ headers: PDF, chunks: CHUNKS }), cloud = new FakeCloud() } = {}) =>
      ({ ...inAnOffscreenDocument({ site, cloud }), site, cloud })

    describe('#download', () => {
      test('opens the offscreen document first', async () => {
        const { client, offscreen } = setUp()

        await client.download('job-1', FILE_LINK)

        expect(offscreen.created).toBe(1)
        expect(offscreen.creations).toEqual([expect.objectContaining({ url: 'pages/offscreen.html', reasons: ['BLOBS'] })])
      })

      test('rejects with a TransferError when the document closes before it answers', async () => {
        const { client, offscreen } = setUp({ site: new FakeSite({ headers: PDF, chunks: CHUNKS, stallAfter: 1 }) })
        const { promise: started, onProgress } = firstCall()
        const download = client.download('job-1', FILE_LINK, { onProgress })
        await started

        await offscreen.closeDocument()

        await expect(download).rejects.toBeInstanceOf(TransferError)
      })
    })

    describe('#upload', () => {
      test('rejects with a TransferError when the host fails with an error of another kind', async () => {
        const { client, cloud } = setUp()
        await client.download('job-1', FILE_LINK)
        cloud.failNext('Folder#upload', new TypeError('a bug'))

        await expect(client.upload('job-1', UPLOAD)).rejects.toMatchObject({ constructor: TransferError })
      })
    })

    describe('#release', () => {
      test('lets the document close 30 seconds after the last file held is released, not before', async () => {
        const { client, offscreen } = setUp()
        await client.download('job-1', FILE_LINK)

        await jest.advanceTimersByTimeAsync(2 * IDLE_MS)
        expect(offscreen.closed).toBe(0)
        await client.release('job-1')
        await jest.advanceTimersByTimeAsync(IDLE_MS)

        expect(offscreen.closed).toBe(1)
      })
    })
  })
})
