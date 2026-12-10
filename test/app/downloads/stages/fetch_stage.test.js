import { jest } from '@jest/globals'
import { FETCH_CONCURRENCY, FetchStage } from '../../../../src/app/downloads/stages/fetch_stage.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { Cancel, Pause, Pipeline, StageFailure } from '../../../../src/lib/pipeline/index.js'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { SiteAccess } from '../../../../src/lib/site_access/index.js'
import { Downloader, FileTooLargeError, HeldFile, NetworkError, SiteRefusedError, TransferError, TransferHost } from '../../../../src/lib/transfer/index.js'
import { Attempt } from '../../../../src/app/models/attempt.js'
import { FakePermissions } from '../../../support/browser/fake_permissions.js'
import { savedAttempt, useVault } from '../../../support/models/attempts.js'
import { FakeTransferHost } from '../../../support/transfer/fake_transfer_host.js'
import { FakeSite, FILE_LINK } from '../../../support/transfer/fake_site.js'

const CLOUD_LIMIT = WebApi.FILE_SIZE_LIMIT
const SIZE_LIMIT = 10_485_760
const context = { attemptId: null, link: FILE_LINK, sizeLimit: SIZE_LIMIT }

// The attempt the job runs, saved afresh for each test: the stage records on it.
beforeEach(async () => {
  await useVault()
  context.attemptId = (await savedAttempt()).id
})

// Site access to the file's site, granted unless told otherwise.
const siteAccessWith = ({ granted = true } = {}) => {
  const permissions = new FakePermissions({ granted: granted ? ['https://site.example/*'] : [] })
  return new SiteAccess({ permissions })
}

// Runs a FetchStage fetching through `transfers`, for the job `job-1`.
function runStage ({
  transfers = new FakeTransferHost(),
  siteAccess = siteAccessWith(),
  online = true,
  input = context,
  onProgress = () => {},
  signal = new AbortController().signal,
  resuming = false
} = {}) {
  const stage = new FetchStage({ transfers, siteAccess, isOnline: () => online })
  return stage.run(input, { jobId: 'job-1', onProgress, signal, resuming })
}

// What the stage fails with when the transfer host rejects with `error`.
async function failureFor (error, { online = true } = {}) {
  const failure = await runStage({ transfers: new FakeTransferHost({ error }), online }).catch((thrown) => thrown)
  expect(failure).toBeInstanceOf(StageFailure)
  return failure
}

describe('FETCH_CONCURRENCY', () => {
  test('runs three fetches at a time in the fetch lane', () => {
    expect(FETCH_CONCURRENCY).toBe(3)
  })
})

describe('FetchStage', () => {
  describe('.definition', () => {
    const { definition } = FetchStage

    test('is named fetch, with the label the user sees', () => {
      expect(definition.name).toBe('fetch')
      expect(definition.label).toBe('Getting the document')
    })

    test.each([
      ['NO_SITE_ACCESS', true, false],
      ['NO_CONNECTION', true, true],
      ['SITE_UNREACHABLE', true, true],
      ['SIGN_IN_NEEDED', true, false],
      ['NOT_FOUND', false, false],
      ['SITE_REFUSED', false, false],
      ['OVER_SIZE_LIMIT', true, false],
      ['OVER_CLOUD_LIMIT', false, false]
    ])('fails for %s, retryable: %s, transient: %s', (reason, retryable, transient) => {
      expect(definition.retryable(reason)).toBe(retryable)
      expect(definition.transient(reason)).toBe(transient)
    })

    test('lets a job be paused and cancelled while it runs', () => {
      expect(definition.pausable).toBe(true)
      expect(definition.cancellable).toBe(true)
    })
  })

  describe('constructor', () => {
    const onLine = Object.getOwnPropertyDescriptor(navigator, 'onLine')
    const setOnLine = (value) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

    afterEach(() => {
      if (onLine === undefined) delete navigator.onLine
      else Object.defineProperty(navigator, 'onLine', onLine)
    })

    test.each([
      [true, 'SITE_UNREACHABLE'],
      [false, 'NO_CONNECTION']
    ])('reads whether the browser is online from navigator.onLine unless told: %s → %s', async (online, reason) => {
      setOnLine(online)
      const stage = new FetchStage({ transfers: new FakeTransferHost({ error: new NetworkError('dropped') }), siteAccess: siteAccessWith() })

      await expect(stage.run(context, { jobId: 'job-1', onProgress: () => {} })).rejects.toMatchObject({ reason })
    })
  })

  describe('.using', () => {
    const job = { id: 'job-1', input: context }
    const run = (Stage, { store = new MemoryLogStore() } = {}) => new Pipeline({ stages: [Stage], wait: async () => {} })
      .run(job, { logger: new Logger({ store }), onChange: () => {} })

    test('builds a stage class the pipeline runs, fetching through the given host', async () => {
      const transfers = new FakeTransferHost({ size: 16 })

      const outcome = await run(FetchStage.using({ transfers, siteAccess: siteAccessWith() }))

      expect(outcome.status).toBe('succeeded')
      expect(outcome.output.file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
    })

    test('leaves an error that is not a fetch\'s to the pipeline, which fails the job as INTERNAL', async () => {
      const transfers = new FakeTransferHost({ error: new TransferError('job job-1 already has a file') })

      const outcome = await run(FetchStage.using({ transfers, siteAccess: siteAccessWith() }))

      expect(outcome.failure).toMatchObject({ stage: 'fetch', reason: 'INTERNAL', retryable: false })
    })

    test('builds a stage class asking the given site access, which the pipeline fails at once without it', async () => {
      const transfers = new FakeTransferHost()

      const outcome = await run(FetchStage.using({ transfers, siteAccess: siteAccessWith({ granted: false }) }))

      expect(outcome.failure).toMatchObject({ stage: 'fetch', reason: 'NO_SITE_ACCESS', retryable: true, transient: false })
      expect(transfers.downloads).toEqual([])
    })

    test('continues a fetch paused in the middle where it stopped, when the job runs again', async () => {
      const site = new FakeSite({ headers: { 'content-type': 'application/pdf', 'content-length': '16', etag: '"v1"' }, chunks: ['%PDF-1.7', ' fixture'], toRange: 'rest' })
      const logger = new Logger({ store: new MemoryLogStore() })
      const transfers = new TransferHost({ downloader: new Downloader({ fetch: site.fetch, logger }), logger })
      const pipeline = new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess: siteAccessWith() })], wait: async () => {} })
      const controller = new AbortController()

      const paused = await pipeline.run(job, { logger, onChange: () => {}, signal: controller.signal, onProgress: () => controller.abort(new Pause()) })
      const resumed = await pipeline.run({ id: job.id, input: paused.output }, { logger, onChange: () => {}, from: paused.resumeFrom, resuming: paused.resumeMidStage })

      expect(paused).toMatchObject({ status: 'paused', resumeFrom: 'fetch', resumeMidStage: true })
      expect(resumed.output.file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
      expect(new Headers(site.requests[1].headers).get('range')).toBe('bytes=8-')
    })

    test('logs neither the link nor its site when the access is missing', async () => {
      const store = new MemoryLogStore()

      await run(FetchStage.using({ transfers: new FakeTransferHost(), siteAccess: siteAccessWith({ granted: false }) }), { store })

      expect(store.list().length).toBeGreaterThan(0)
      store.list().forEach((entry) => expect(JSON.stringify(entry)).not.toContain('site.example'))
    })
  })

  describe('.maxBytes', () => {
    test("is the cloud's limit when the configuration has none", () => {
      expect(FetchStage.maxBytes({ sizeLimit: null })).toBe(CLOUD_LIMIT)
    })

    test("is the configuration's limit when it is below the cloud's", () => {
      expect(FetchStage.maxBytes({ sizeLimit: SIZE_LIMIT })).toBe(SIZE_LIMIT)
    })

    test("is the cloud's limit when the configuration's is above it", () => {
      expect(FetchStage.maxBytes({ sizeLimit: CLOUD_LIMIT + 1 })).toBe(CLOUD_LIMIT)
    })
  })

  describe('#run', () => {
    test('has the host download the link for the job, up to the largest size accepted', async () => {
      const transfers = new FakeTransferHost()

      await runStage({ transfers })

      expect(transfers.downloads).toEqual([expect.objectContaining({ jobId: 'job-1', link: FILE_LINK, maxBytes: SIZE_LIMIT })])
    })

    test('passes the signal to the host, and has it fetch from the start when not resuming', async () => {
      const transfers = new FakeTransferHost()
      const { signal } = new AbortController()

      await runStage({ transfers, signal })

      expect(transfers.downloads[0]).toMatchObject({ signal, resume: false })
    })

    test('has the host continue the download when resuming', async () => {
      const transfers = new FakeTransferHost()

      await runStage({ transfers, resuming: true })

      expect(transfers.downloads[0].resume).toBe(true)
    })

    test('rejects with the Pause when paused, leaving the host what it fetched', async () => {
      const pause = new Pause()
      const transfers = new FakeTransferHost({ error: pause })

      await expect(runStage({ transfers })).rejects.toBe(pause)
      expect(transfers.releases).toEqual([])
    })

    test('rejects with the Cancel when cancelled, and has the host drop what it fetched', async () => {
      const cancel = new Cancel()
      const transfers = new FakeTransferHost({ error: cancel })

      await expect(runStage({ transfers })).rejects.toBe(cancel)
      expect(transfers.releases).toEqual(['job-1'])
    })

    test('resolves with the file the host holds', async () => {
      const transfers = new FakeTransferHost({ size: 16, type: 'application/pdf' })

      await expect(runStage({ transfers })).resolves.toEqual({ file: new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }) })
    })

    test('reports the progress as it comes, with the fraction done', async () => {
      const transfers = new FakeTransferHost({ progress: [{ done: 8, total: 16 }, { done: 16, total: 16 }] })
      const onProgress = jest.fn()

      await runStage({ transfers, onProgress })

      expect(onProgress.mock.calls).toEqual([
        [{ fraction: 0.5, done: 8, total: 16 }],
        [{ fraction: 1, done: 16, total: 16 }]
      ])
    })

    test('records the progress on the attempt, the last one once fetched', async () => {
      const transfers = new FakeTransferHost({ progress: [{ done: 8, total: 16 }, { done: 16, total: 16 }] })

      await runStage({ transfers })

      expect((await Attempt.find(context.attemptId)).progress).toEqual({ done: 16, total: 16 })
    })

    test('reports a fraction of 0 while the site has not said the size', async () => {
      const transfers = new FakeTransferHost({ progress: [{ done: 8, total: null }] })
      const onProgress = jest.fn()

      await runStage({ transfers, onProgress })

      expect(onProgress.mock.calls).toEqual([[{ fraction: 0, done: 8 }]])
    })

    describe("without the site's access", () => {
      test('fails for NO_SITE_ACCESS, retryable and not transient', async () => {
        const failure = await runStage({ siteAccess: siteAccessWith({ granted: false }) }).catch((thrown) => thrown)

        expect(failure).toBeInstanceOf(StageFailure)
        expect(failure).toMatchObject({ stage: 'fetch', reason: 'NO_SITE_ACCESS', retryable: true, transient: false })
      })

      test('never has the host fetch', async () => {
        const transfers = new FakeTransferHost()

        await runStage({ transfers, siteAccess: siteAccessWith({ granted: false }) }).catch(() => {})

        expect(transfers.downloads).toEqual([])
      })

      test("puts neither the link nor its site in the failure's details", async () => {
        const failure = await runStage({ siteAccess: siteAccessWith({ granted: false }) }).catch((thrown) => thrown)

        expect(JSON.stringify(failure)).not.toContain('site.example')
      })
    })

    describe('when the fetch fails', () => {
      test.each([
        ['NO_CONNECTION', 'a network error while offline', new NetworkError('no connection'), false, {}],
        ['SITE_UNREACHABLE', "a network error while online, with the site's access granted", new NetworkError('status 503'), true, {}],
        ['SIGN_IN_NEEDED', 'the site refusing with 401', new SiteRefusedError('status 401', { status: 401 }), true, { status: 401 }],
        ['SIGN_IN_NEEDED', 'the site refusing with 403', new SiteRefusedError('status 403', { status: 403 }), true, { status: 403 }],
        ['NOT_FOUND', 'the site refusing with 404', new SiteRefusedError('status 404', { status: 404 }), true, { status: 404 }],
        ['NOT_FOUND', 'the site refusing with 410', new SiteRefusedError('status 410', { status: 410 }), true, { status: 410 }],
        ['SITE_REFUSED', 'the site refusing with another status', new SiteRefusedError('status 400', { status: 400 }), true, { status: 400 }],
        [
          'OVER_SIZE_LIMIT', "a file over the configuration's limit",
          new FileTooLargeError('too large', { size: SIZE_LIMIT + 1, limit: SIZE_LIMIT }), true, { size: SIZE_LIMIT + 1, limit: SIZE_LIMIT }
        ],
        [
          'OVER_CLOUD_LIMIT', "a file over the cloud's limit",
          new FileTooLargeError('too large', { size: CLOUD_LIMIT + 1, limit: CLOUD_LIMIT }), true, { size: CLOUD_LIMIT + 1, limit: CLOUD_LIMIT }
        ]
      ])('fails for %s on %s, with its details', async (reason, _, error, online, details) => {
        const failure = await failureFor(error, { online })

        expect(failure).toMatchObject({
          stage: 'fetch',
          reason,
          retryable: FetchStage.definition.retryable(reason),
          transient: FetchStage.definition.transient(reason),
          details
        })
      })

      test("puts no link in the failure's details", async () => {
        const failures = await Promise.all([
          failureFor(new NetworkError('dropped')),
          failureFor(new SiteRefusedError('status 404', { status: 404 })),
          failureFor(new FileTooLargeError('too large', { size: SIZE_LIMIT + 1, limit: SIZE_LIMIT }))
        ])

        failures.forEach((failure) => expect(JSON.stringify(failure)).not.toContain(FILE_LINK))
      })

      test("fails for OVER_CLOUD_LIMIT when the configuration's limit is above the cloud's", async () => {
        const transfers = new FakeTransferHost({ error: new FileTooLargeError('too large', { size: CLOUD_LIMIT + 1, limit: CLOUD_LIMIT }) })

        const failure = await runStage({ transfers, input: { ...context, sizeLimit: CLOUD_LIMIT * 2 } }).catch((thrown) => thrown)

        expect(failure).toMatchObject({ reason: 'OVER_CLOUD_LIMIT' })
        expect(transfers.downloads[0].maxBytes).toBe(CLOUD_LIMIT)
      })

      test('rethrows any other error unchanged', async () => {
        const error = new TransferError('job job-1 already has a file')

        await expect(runStage({ transfers: new FakeTransferHost({ error }) })).rejects.toBe(error)
      })
    })
  })
})
