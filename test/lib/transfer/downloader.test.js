/** @jest-environment node */
import { jest } from '@jest/globals'
import { Downloader, FileTooLargeError, NetworkError, SiteRefusedError } from '../../../src/lib/transfer/index.js'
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
      const reason = new Error('cancelled by the user')

      test('rejects with the signal\'s reason when it is already aborted', async () => {
        const { downloader } = aDownloader(new FakeSite({ chunks: ['%PDF'] }))

        await expect(downloader.download(FILE_LINK, { signal: AbortSignal.abort(reason) })).rejects.toBe(reason)
      })

      test('rejects with the signal\'s reason and stops the body when aborted before the first byte', async () => {
        const site = new FakeSite({ chunks: ['%PDF'], stallAfter: 0 })
        const { downloader } = aDownloader(site)
        const controller = new AbortController()

        const download = downloader.download(FILE_LINK, { signal: controller.signal })
        await aMoment()
        controller.abort(reason)

        await expect(download).rejects.toBe(reason)
        expect(site.stopped).toBe(true)
      })

      test('rejects with the signal\'s reason and stops the body when aborted while reading it', async () => {
        const site = new FakeSite({ chunks: ['%PDF', '-1.7', ' fix'] })
        const { downloader } = aDownloader(site)
        const controller = new AbortController()

        const download = downloader.download(FILE_LINK, { signal: controller.signal, onProgress: () => controller.abort(reason) })

        await expect(download).rejects.toBe(reason)
        expect(site.chunksSent).toBe(1)
        expect(site.stopped).toBe(true)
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
