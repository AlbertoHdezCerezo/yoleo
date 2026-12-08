/** @jest-environment node */
import { jest } from '@jest/globals'
import { DownloadInterruptedError, Downloader, FileTooLargeError, NetworkError, PartialDownload, SiteRefusedError } from '../../../src/lib/transfer/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeSite, FILE_LINK } from '../../support/transfer/fake_site.js'

const IDLE_TIMEOUT_MS = 1_000
const PDF = { 'content-type': 'application/pdf' }

// A Downloader fetching from `site`, and the store of its logs.
function aDownloader (site) {
  const store = new MemoryLogStore()
  const downloader = new Downloader({ fetch: site.fetch, logger: new Logger({ store }), idleTimeoutMs: IDLE_TIMEOUT_MS })
  return { downloader, store }
}

// A file of 12 bytes, with its validators, which the site sends in three chunks.
const VALIDATED = { ...PDF, 'content-length': '12', etag: '"v1"', 'last-modified': 'Mon, 07 Dec 2026 10:00:00 GMT' }
const CHUNKS = ['%PDF', '-1.7', ' fix']

// What a download of that file had fetched when it was stopped: its first chunk.
const aPartial = ({ etag = '"v1"', lastModified = null, bytes = '%PDF' } = {}) =>
  new PartialDownload({ bytes: new Blob([bytes], { type: 'application/pdf' }), etag, lastModified })

// Lets the download reach the read it waits on.
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('Downloader', () => {
  describe('#download', () => {
    test('returns the file as a Blob with the site\'s type', async () => {
      const site = new FakeSite({ headers: PDF, chunks: ['%PDF', '-1.7 ', 'fixture'] })
      const { downloader } = aDownloader(site)

      const blob = await downloader.download(FILE_LINK)

      expect(blob).toBeInstanceOf(Blob)
      expect(blob.type).toBe('application/pdf')
      expect(await blob.text()).toBe('%PDF-1.7 fixture')
    })

    test('sends a GET to the link with the site\'s cookies', async () => {
      const site = new FakeSite({ chunks: ['%PDF'] })
      const { downloader } = aDownloader(site)

      await downloader.download(FILE_LINK)

      expect(site.requests).toEqual([expect.objectContaining({ url: FILE_LINK, method: 'GET', credentials: 'include' })])
    })

    test('reports the progress after each chunk, with the total from Content-Length', async () => {
      const site = new FakeSite({ headers: { 'content-length': '10' }, chunks: ['%PDF', '-1.7', 'xx'] })
      const { downloader } = aDownloader(site)
      const onProgress = jest.fn()

      await downloader.download(FILE_LINK, { onProgress })

      expect(onProgress.mock.calls).toEqual([
        [{ done: 4, total: 10 }],
        [{ done: 8, total: 10 }],
        [{ done: 10, total: 10 }]
      ])
    })

    test('reports a null total when the site does not send Content-Length', async () => {
      const site = new FakeSite({ chunks: ['%PDF', '-1.7'] })
      const { downloader } = aDownloader(site)
      const onProgress = jest.fn()

      await downloader.download(FILE_LINK, { onProgress })

      expect(onProgress.mock.calls).toEqual([[{ done: 4, total: null }], [{ done: 8, total: null }]])
    })

    test('keeps going while bytes keep coming, however long it takes in all', async () => {
      jest.useFakeTimers()
      try {
        const chunks = Array.from({ length: 5 }, () => 'data')
        const site = new FakeSite({ chunks, delayMs: IDLE_TIMEOUT_MS / 2 })
        const { downloader } = aDownloader(site)

        const download = downloader.download(FILE_LINK)
        await jest.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS * 3)

        expect((await download).size).toBe(20)
      } finally {
        jest.useRealTimers()
      }
    })

    describe('with maxBytes', () => {
      test('fails with a FileTooLargeError without reading the body when Content-Length is over it', async () => {
        const site = new FakeSite({ headers: { 'content-length': '12' }, chunks: ['%PDF-1.7 fix'] })
        const { downloader } = aDownloader(site)

        const error = await downloader.download(FILE_LINK, { maxBytes: 10 }).catch((error) => error)

        expect(error).toBeInstanceOf(FileTooLargeError)
        expect(error).toEqual(expect.objectContaining({ size: 12, limit: 10 }))
        expect(site.chunksSent).toBe(0)
      })

      test('fails with a FileTooLargeError and stops the body once the bytes read pass it', async () => {
        const site = new FakeSite({ chunks: ['%PDF', '-1.7', ' fix', 'ture'] })
        const { downloader } = aDownloader(site)

        const error = await downloader.download(FILE_LINK, { maxBytes: 10 }).catch((error) => error)

        expect(error).toBeInstanceOf(FileTooLargeError)
        expect(error).toEqual(expect.objectContaining({ size: 12, limit: 10 }))
        expect(site.chunksSent).toBe(3)
        expect(site.stopped).toBe(true)
      })

      test('returns a file of exactly maxBytes', async () => {
        const site = new FakeSite({ headers: { 'content-length': '8' }, chunks: ['%PDF', '-1.7'] })
        const { downloader } = aDownloader(site)

        await expect(downloader.download(FILE_LINK, { maxBytes: 8 })).resolves.toEqual(expect.objectContaining({ size: 8 }))
      })
    })

    describe('with a signal', () => {
      const reason = new Error('paused by the user')

      test('rejects with a DownloadInterruptedError with the signal\'s reason when it is already aborted', async () => {
        const { downloader } = aDownloader(new FakeSite({ chunks: ['%PDF'] }))

        const error = await downloader.download(FILE_LINK, { signal: AbortSignal.abort(reason) }).catch((error) => error)

        expect(error).toBeInstanceOf(DownloadInterruptedError)
        expect(error.reason).toBe(reason)
        expect(error.partial.size).toBe(0)
      })

      test('rejects with a DownloadInterruptedError and stops the body when aborted before the first byte', async () => {
        const site = new FakeSite({ chunks: ['%PDF'], stallAfter: 0 })
        const { downloader } = aDownloader(site)
        const controller = new AbortController()

        const download = downloader.download(FILE_LINK, { signal: controller.signal }).catch((error) => error)
        await aMoment()
        controller.abort(reason)

        expect(await download).toMatchObject({ constructor: DownloadInterruptedError, reason })
        expect(site.stopped).toBe(true)
      })

      test('rejects with the bytes read so far and the site\'s validators when aborted while reading the body', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS })
        const { downloader } = aDownloader(site)
        const controller = new AbortController()

        const error = await downloader.download(FILE_LINK, { signal: controller.signal, onProgress: () => controller.abort(reason) })
          .catch((error) => error)

        expect(error).toMatchObject({ constructor: DownloadInterruptedError, reason })
        expect(await error.partial.bytes.text()).toBe('%PDF')
        expect(error.partial).toMatchObject({ etag: '"v1"', lastModified: 'Mon, 07 Dec 2026 10:00:00 GMT' })
        expect(error.partial.bytes.type).toBe('application/pdf')
        expect(site.chunksSent).toBe(1)
        expect(site.stopped).toBe(true)
      })
    })

    describe('from a partial download', () => {
      test('asks for the rest only if the file has not changed, with Range and If-Range', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)

        await downloader.download(FILE_LINK, { from: aPartial() })

        expect(new Headers(site.requests[0].headers).get('range')).toBe('bytes=4-')
        expect(new Headers(site.requests[0].headers).get('if-range')).toBe('"v1"')
      })

      test('puts Last-Modified in If-Range when the site sent no ETag', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)

        await downloader.download(FILE_LINK, { from: aPartial({ etag: null, lastModified: 'Mon, 07 Dec 2026 10:00:00 GMT' }) })

        expect(new Headers(site.requests[0].headers).get('if-range')).toBe('Mon, 07 Dec 2026 10:00:00 GMT')
      })

      test('returns the whole file when the site sends the rest', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)

        const blob = await downloader.download(FILE_LINK, { from: aPartial() })

        expect(await blob.text()).toBe('%PDF-1.7 fix')
        expect(blob.type).toBe('application/pdf')
        expect(site.requests).toHaveLength(1)
      })

      test('reports the progress from the bytes kept, with the whole file\'s size', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)
        const onProgress = jest.fn()

        await downloader.download(FILE_LINK, { from: aPartial(), onProgress })

        expect(onProgress.mock.calls).toEqual([[{ done: 8, total: 12 }], [{ done: 12, total: 12 }]])
      })

      test('rejects with the bytes kept and those read since when aborted again', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)
        const controller = new AbortController()

        const error = await downloader.download(FILE_LINK, { from: aPartial(), signal: controller.signal, onProgress: () => controller.abort() })
          .catch((error) => error)

        expect(error).toBeInstanceOf(DownloadInterruptedError)
        expect(await error.partial.bytes.text()).toBe('%PDF-1.7')
        expect(error.partial.validator).toBe('"v1"')
      })

      test.each([
        ['the site does not allow continuing', { toRange: 'whole' }, aPartial()],
        ['the file changed', { toRange: 'rest' }, aPartial({ etag: '"v0"', bytes: 'XXXX' })]
      ])('fetches the file from the start when %s', async (_, answer, from) => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, ...answer })
        const { downloader } = aDownloader(site)
        const onProgress = jest.fn()

        const blob = await downloader.download(FILE_LINK, { from, onProgress })

        expect(await blob.text()).toBe('%PDF-1.7 fix')
        expect(onProgress.mock.calls[0]).toEqual([{ done: 4, total: 12 }])
        expect(site.requests).toHaveLength(1)
      })

      test.each([
        ['416', 'unsatisfiable'],
        ['a Content-Range that starts elsewhere', 'elsewhere']
      ])('asks again for the whole file on %s', async (_, toRange) => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange })
        const { downloader } = aDownloader(site)

        const blob = await downloader.download(FILE_LINK, { from: aPartial() })

        expect(await blob.text()).toBe('%PDF-1.7 fix')
        expect(site.requests).toHaveLength(2)
        expect(new Headers(site.requests[1].headers).has('range')).toBe(false)
      })

      test('fetches the file from the start, without Range, when the bytes kept have no validator', async () => {
        const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
        const { downloader } = aDownloader(site)

        const blob = await downloader.download(FILE_LINK, { from: aPartial({ etag: 'W/"weak"', lastModified: null }) })

        expect(await blob.text()).toBe('%PDF-1.7 fix')
        expect(new Headers(site.requests[0].headers).has('range')).toBe(false)
      })

      test('fails as without a range when the site answers with an error', async () => {
        const { downloader } = aDownloader(new FakeSite({ status: 404, headers: VALIDATED }))

        await expect(downloader.download(FILE_LINK, { from: aPartial() })).rejects.toMatchObject({ constructor: SiteRefusedError, status: 404 })
      })

      describe('with maxBytes', () => {
        test('counts the bytes kept against the Content-Length of the rest', async () => {
          const site = new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange: 'rest' })
          const { downloader } = aDownloader(site)

          const error = await downloader.download(FILE_LINK, { from: aPartial(), maxBytes: 10 }).catch((error) => error)

          expect(error).toMatchObject({ constructor: FileTooLargeError, size: 12, limit: 10 })
          expect(site.chunksSent).toBe(0)
        })

        test('counts the bytes kept against the bytes read', async () => {
          const { 'content-length': _, ...withoutLength } = VALIDATED
          const site = new FakeSite({ headers: withoutLength, chunks: CHUNKS, toRange: 'rest' })
          const { downloader } = aDownloader(site)

          const error = await downloader.download(FILE_LINK, { from: aPartial(), maxBytes: 10 }).catch((error) => error)

          expect(error).toMatchObject({ constructor: FileTooLargeError, size: 12, limit: 10 })
        })
      })
    })

    describe('when it fails', () => {
      test('fails with a NetworkError when the site cannot be reached', async () => {
        const { downloader } = aDownloader(new FakeSite({ unreachable: true }))

        await expect(downloader.download(FILE_LINK)).rejects.toThrow(NetworkError)
      })

      test('fails with a NetworkError when the connection drops while reading', async () => {
        const { downloader } = aDownloader(new FakeSite({ chunks: ['%PDF', '-1.7'], failAfter: 1 }))

        await expect(downloader.download(FILE_LINK)).rejects.toThrow(NetworkError)
      })

      test('fails with a NetworkError and stops the body when no byte comes for the idle timeout', async () => {
        jest.useFakeTimers()
        try {
          const site = new FakeSite({ chunks: ['%PDF', '-1.7'], stallAfter: 1 })
          const { downloader } = aDownloader(site)

          const failure = downloader.download(FILE_LINK).catch((error) => error)
          await jest.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS)

          expect(await failure).toBeInstanceOf(NetworkError)
          expect(site.stopped).toBe(true)
        } finally {
          jest.useRealTimers()
        }
      })

      test.each([500, 503, 408, 429])('fails with a NetworkError on HTTP %i', async (status) => {
        const { downloader } = aDownloader(new FakeSite({ status }))

        await expect(downloader.download(FILE_LINK)).rejects.toThrow(NetworkError)
      })

      test.each([401, 403, 404])('fails with a SiteRefusedError with its status on HTTP %i', async (status) => {
        const { downloader } = aDownloader(new FakeSite({ status }))

        const error = await downloader.download(FILE_LINK).catch((error) => error)

        expect(error).toBeInstanceOf(SiteRefusedError)
        expect(error.status).toBe(status)
      })

      test.each([
        ['no connection', { unreachable: true }, true],
        ['a dropped connection', { chunks: ['%PDF'], failAfter: 0 }, true],
        ['HTTP 503', { status: 503 }, true],
        ['HTTP 403', { status: 403 }, false],
        ['a file too large', { headers: { 'content-length': '99' } }, false]
      ])('says whether trying again may help on %s', async (_, answer, retryable) => {
        const { downloader } = aDownloader(new FakeSite(answer))

        const error = await downloader.download(FILE_LINK, { maxBytes: 10 }).catch((error) => error)

        expect(error.retryable).toBe(retryable)
      })
    })

    describe('logging', () => {
      test('logs the answer and the bytes read', async () => {
        const site = new FakeSite({ headers: { 'content-length': '8' }, chunks: ['%PDF', '-1.7'] })
        const { downloader, store } = aDownloader(site)

        await downloader.download(FILE_LINK)

        expect(store.list().filter(({ level }) => level === 'info')).toEqual([
          expect.objectContaining({ context: { area: 'transfer' } }),
          expect.objectContaining({ context: { area: 'transfer' } })
        ])
      })

      test('logs the progress at debug level at most once per tenth of the file', async () => {
        const chunks = Array.from({ length: 40 }, () => 'x')
        const site = new FakeSite({ headers: { 'content-length': '40' }, chunks })
        const { downloader, store } = aDownloader(site)

        await downloader.download(FILE_LINK)

        expect(store.list().filter(({ level }) => level === 'debug')).toHaveLength(10)
      })

      test.each([503, 404])('logs a failure on HTTP %i as a warning', async (status) => {
        const { downloader, store } = aDownloader(new FakeSite({ status }))

        await downloader.download(FILE_LINK).catch(() => {})

        expect(store.list().at(-1)).toEqual(expect.objectContaining({ level: 'warn', context: { area: 'transfer' } }))
      })

      test.each([
        ['continuing', 'rest'],
        ['starting over', 'whole']
      ])('logs %s as info, besides the answer and the bytes read', async (_, toRange) => {
        const { downloader, store } = aDownloader(new FakeSite({ headers: VALIDATED, chunks: CHUNKS, toRange }))

        await downloader.download(FILE_LINK, { from: aPartial() })

        expect(store.list().filter(({ level }) => level === 'info')).toEqual([
          expect.objectContaining({ context: { area: 'transfer' } }),
          expect.objectContaining({ context: { area: 'transfer' } }),
          expect.objectContaining({ context: { area: 'transfer' } })
        ])
      })

      test('logs a stop it was asked for as info', async () => {
        const controller = new AbortController()
        const { downloader, store } = aDownloader(new FakeSite({ chunks: ['%PDF', '-1.7'] }))

        await downloader.download(FILE_LINK, { signal: controller.signal, onProgress: () => controller.abort() }).catch(() => {})

        expect(store.list().at(-1)).toEqual(expect.objectContaining({ level: 'info', context: { area: 'transfer' } }))
      })

      test('never puts the link in a log or an error', async () => {
        const failures = [
          { unreachable: true },
          { chunks: ['%PDF'], failAfter: 0 },
          { status: 404 },
          { headers: { 'content-length': '40' }, chunks: ['%PDF-1.7 fixture'] }
        ]
        const errors = await Promise.all(failures.map(async (answer) => {
          const { downloader, store } = aDownloader(new FakeSite(answer))
          const error = await downloader.download(FILE_LINK, { maxBytes: 20 }).catch((error) => error)
          return { error, store }
        }))

        errors.forEach(({ error, store }) => {
          expect(error.message).not.toContain(FILE_LINK)
          store.list().forEach(({ content }) => expect(content).not.toContain(FILE_LINK))
        })
      })
    })
  })
})
