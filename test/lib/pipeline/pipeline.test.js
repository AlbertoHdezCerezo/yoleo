import { jest } from '@jest/globals'
import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseStage, Cancel, InterruptionRefusedError, Pause, Pipeline } from '../../../src/lib/pipeline/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { JobProgress } from '../../../src/lib/pipeline/job_progress.js'
import { Outcome } from '../../../src/lib/pipeline/outcome.js'
import { StatusChange } from '../../../src/lib/pipeline/status_change.js'

const LINK = 'https://example.com/private-notes.pdf'
const DOCUMENT_NAME = 'Private notes'

// What the fake stages did, in order, shared with the onChange spies.
let events

class FetchStage extends BaseStage {
  static {
    this.named('fetch')
    this.label('Getting the document')
    this.fails('SITE_UNREACHABLE', { retryable: true })
  }

  async run (context, { onProgress }) {
    events.push(['ran', 'fetch', context])
    onProgress({ fraction: 0.5, done: 5, total: 10 })
    return { bytes: 10 }
  }
}

class InspectStage extends BaseStage {
  static {
    this.named('inspect')
  }

  async run (context) {
    events.push(['ran', 'inspect', context])
  }
}

class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.label('Checking the document')
    this.fails('TOO_LARGE', { retryable: true })
  }

  async run (context) {
    events.push(['ran', 'check', context])
    if (context.bytes > context.sizeLimit) throw this.failure('TOO_LARGE', { size: context.bytes, limit: context.sizeLimit })
    return { format: 'pdf' }
  }
}

class BrokenStage extends BaseStage {
  static {
    this.named('broken')
  }

  async run (context) {
    events.push(['ran', 'broken', context])
    throw new TypeError(`could not read ${context.link} (${context.name})`)
  }
}

class ProgressStage extends BaseStage {
  static {
    this.named('progress')
  }

  async run (context, { onProgress }) {
    Array.from({ length: 100 }, (_, index) => (index + 1) / 100)
      .forEach(fraction => onProgress({ fraction }))
  }
}

// Called when the download stage starts waiting; replaced by each test that needs it.
let downloadStarted = () => {}

/** Can be paused and cancelled: waits until its signal aborts, then stops; continues at once when resuming. */
class DownloadStage extends BaseStage {
  static {
    this.named('download')
    this.pausable()
    this.cancellable()
  }

  async run (context, { signal, resuming }) {
    events.push(['ran', 'download', { resuming }])
    if (resuming) return { bytes: 10 }

    downloadStarted()
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  }
}

// Finishes the send stage; set each time it starts.
let finishSending = () => {}

/** Can be neither paused nor cancelled: runs until the test finishes it, whatever its signal does. */
class SendStage extends BaseStage {
  static {
    this.named('send')
  }

  async run () {
    events.push(['ran', 'send'])
    await new Promise(resolve => { finishSending = resolve })
  }
}

/** A clock that moves one second forward each time it is read. */
function steppingClock () {
  let seconds = 0
  return () => new Date(Date.UTC(2026, 11, 5, 10, 0, seconds++))
}

describe('Pipeline', () => {
  let store, logger, changes, onChange

  const job = { id: 'attempt-1', input: { link: LINK, name: DOCUMENT_NAME, sizeLimit: 100 } }

  beforeEach(() => {
    events = []
    changes = []
    store = new MemoryLogStore()
    logger = new Logger({ store })
    onChange = async (change) => {
      changes.push(change)
      events.push(['changed', change.status])
    }
  })

  describe('constructor', () => {
    test('accepts stages that follow every rule', () => {
      expect(() => new Pipeline({ stages: [FetchStage, InspectStage, CheckStage] })).not.toThrow()
    })

    test('refuses a stage without a name', () => {
      class NamelessStage extends BaseStage {}

      expect(() => new Pipeline({ stages: [FetchStage, NamelessStage] })).toThrow(DeclarationError)
    })

    test('refuses a stage whose definition breaks another rule', () => {
      class SloppyStage extends BaseStage {
        static {
          this.named('sloppy')
          this.fails('too large', { retryable: true })
        }
      }

      expect(() => new Pipeline({ stages: [SloppyStage] })).toThrow(DeclarationError)
    })

    test('refuses two stages with the same name, naming the second', () => {
      class SecondFetchStage extends FetchStage {}

      expect(() => new Pipeline({ stages: [FetchStage, SecondFetchStage] }))
        .toThrow(expect.objectContaining({ name: 'DeclarationError', owner: 'SecondFetchStage' }))
    })
  })

  describe('#statuses', () => {
    test('lists the running and retrying statuses in stage order, then succeeded, failed, paused and cancelled', () => {
      const pipeline = new Pipeline({ stages: [FetchStage, InspectStage, CheckStage] })

      expect(pipeline.statuses).toEqual([
        'running:fetch', 'retrying:fetch',
        'running:inspect', 'retrying:inspect',
        'running:check', 'retrying:check',
        'succeeded', 'failed', 'paused', 'cancelled'
      ])
    })
  })

  describe('#run', () => {
    describe('when every stage returns', () => {
      const pipeline = new Pipeline({ stages: [FetchStage, InspectStage, CheckStage], now: steppingClock() })

      test('runs the stages in order, each with the input and what the earlier ones returned', async () => {
        await pipeline.run(job, { logger, onChange })

        expect(events.filter(([kind]) => kind === 'ran')).toEqual([
          ['ran', 'fetch', job.input],
          ['ran', 'inspect', { ...job.input, bytes: 10 }],
          ['ran', 'check', { ...job.input, bytes: 10 }]
        ])
      })

      test("gives every stage the job's id", async () => {
        const jobIds = []
        class IdentifiedStage extends BaseStage {
          static {
            this.named('identified')
          }

          async run (context, { jobId }) {
            jobIds.push(jobId)
          }
        }

        await new Pipeline({ stages: [IdentifiedStage] }).run(job, { logger, onChange })

        expect(jobIds).toEqual(['attempt-1'])
      })

      test('resolves as succeeded, with the final context as its output', async () => {
        const outcome = await pipeline.run(job, { logger, onChange })

        expect(outcome).toBeInstanceOf(Outcome)
        expect(outcome).toEqual({ status: 'succeeded', failure: null, output: { ...job.input, bytes: 10, format: 'pdf' }, resumeFrom: null, resumeMidStage: false })
      })

      test('reports every status in order, with the job id and the time of the change', async () => {
        await pipeline.run(job, { logger, onChange })

        expect(changes.map(change => change.status)).toEqual(['running:fetch', 'running:inspect', 'running:check', 'succeeded'])
        changes.forEach(change => {
          expect(change).toBeInstanceOf(StatusChange)
          expect(change.jobId).toBe('attempt-1')
          expect(change.retry).toBe(0)
          expect(change.failure).toBeNull()
          expect(new Date(change.at).toISOString()).toBe(change.at)
        })
      })

      test('awaits each status change before the stage runs', async () => {
        const slowOnChange = async (change) => {
          await new Promise(resolve => setTimeout(resolve, 5))
          events.push(['changed', change.status])
        }

        await pipeline.run(job, { logger, onChange: slowOnChange })

        expect(events.map(([kind, name]) => `${kind} ${name}`)).toEqual([
          'changed running:fetch', 'ran fetch',
          'changed running:inspect', 'ran inspect',
          'changed running:check', 'ran check',
          'changed succeeded'
        ])
      })

      test('carries the label over from the last stage that has one', async () => {
        await pipeline.run(job, { logger, onChange })

        expect(changes.map(change => change.label)).toEqual([
          'Getting the document', 'Getting the document', 'Checking the document', 'Checking the document'
        ])
      })

      test("reports the stages' progress with the job id and the stage", async () => {
        const onProgress = jest.fn()

        await pipeline.run(job, { logger, onChange, onProgress })

        expect(onProgress.mock.calls[0][0]).toBeInstanceOf(JobProgress)
        expect(onProgress.mock.calls).toEqual([[{ jobId: 'attempt-1', stage: 'fetch', fraction: 0.5, done: 5, total: 10 }]])
      })

      test.each([
        ['throws', () => { throw new Error('the popup is closed') }],
        ['rejects', async () => { throw new Error('the popup is closed') }]
      ])('still succeeds when onProgress %s, and logs a warning', async (_, onProgress) => {
        const outcome = await pipeline.run(job, { logger, onChange, onProgress })

        expect(outcome.status).toBe('succeeded')
        expect(store.list().filter(log => log.level === 'warn').map(log => log.context)).toEqual([{ stage: 'fetch' }])
      })

      test('logs every stage starting and ending, then the success, at info level', async () => {
        await pipeline.run(job, { logger, onChange })

        expect(store.list().map(log => [log.level, log.context.stage])).toEqual([
          ['info', 'fetch'], ['debug', 'fetch'], ['info', 'fetch'],
          ['info', 'inspect'], ['info', 'inspect'],
          ['info', 'check'], ['info', 'check'],
          ['info', undefined]
        ])
      })
    })

    describe('when a stage fails for a declared reason', () => {
      const pipeline = new Pipeline({ stages: [FetchStage, CheckStage, InspectStage], now: steppingClock() })
      const tooLargeJob = { id: 'attempt-2', input: { ...job.input, sizeLimit: 5 } }

      test('resolves as failed, with the stage, the reason, whether a retry may help and the details', async () => {
        const outcome = await pipeline.run(tooLargeJob, { logger, onChange })

        expect(outcome).toBeInstanceOf(Outcome)
        expect(outcome.failure).toBeInstanceOf(JobFailure)
        expect(outcome).toEqual({
          status: 'failed',
          failure: { stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: { size: 10, limit: 5 } },
          output: null,
          resumeFrom: null,
          resumeMidStage: false
        })
      })

      test('runs no later stage', async () => {
        await pipeline.run(tooLargeJob, { logger, onChange })

        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['fetch', 'check'])
      })

      test('reports the failure as the last status change', async () => {
        await pipeline.run(tooLargeJob, { logger, onChange })

        expect(changes.map(change => change.status)).toEqual(['running:fetch', 'running:check', 'failed'])
        expect(changes.at(-1)).toMatchObject({
          jobId: 'attempt-2',
          label: 'Checking the document',
          failure: { stage: 'check', reason: 'TOO_LARGE', retryable: true }
        })
      })

      test('logs the failure at error level, with the stage, the reason and no retries', async () => {
        await pipeline.run(tooLargeJob, { logger, onChange })

        expect(store.list().map(log => log.level)).toEqual(['info', 'debug', 'info', 'info', 'error'])
        expect(store.list().at(-1).context).toEqual({ stage: 'check', reason: 'TOO_LARGE', retries: 0 })
      })
    })

    describe('when a stage throws an unexpected error', () => {
      const pipeline = new Pipeline({ stages: [BrokenStage, FetchStage] })

      test('resolves as failed for the reason INTERNAL, not retryable, and runs no later stage', async () => {
        const outcome = await pipeline.run(job, { logger, onChange })

        expect(outcome.status).toBe('failed')
        expect(outcome.failure).toMatchObject({ stage: 'broken', reason: 'INTERNAL', retryable: false })
        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['broken'])
      })

      test('logs the failure at error level, with the stage and the reason', async () => {
        await pipeline.run(job, { logger, onChange })

        expect(store.list().at(-1)).toMatchObject({ level: 'error', context: { stage: 'broken', reason: 'INTERNAL' } })
      })
    })

    describe('when onChange fails', () => {
      const pipeline = new Pipeline({ stages: [FetchStage, CheckStage] })
      const storageError = new Error('the storage quota is exceeded')

      test('rejects with its error before the stage runs', async () => {
        const failingOnChange = async () => { throw storageError }

        await expect(pipeline.run(job, { logger, onChange: failingOnChange })).rejects.toBe(storageError)
        expect(events).toEqual([])
      })

      test('rejects when the final status cannot be stored', async () => {
        const failingAtTheEnd = async (change) => {
          if (change.status === 'succeeded') throw storageError
        }

        await expect(pipeline.run(job, { logger, onChange: failingAtTheEnd })).rejects.toBe(storageError)
        expect(store.list().at(-1).level).toBe('error')
      })
    })

    describe('when its signal aborts with a Pause while a pausable stage runs', () => {
      const pipeline = new Pipeline({ stages: [FetchStage, DownloadStage, CheckStage] })

      const pausedRun = async () => {
        const controller = new AbortController()
        const started = new Promise(resolve => { downloadStarted = resolve })
        const running = pipeline.run(job, { logger, onChange, signal: controller.signal })
        await started
        controller.abort(new Pause())
        return running
      }

      test('resolves as paused in that stage, in the middle of it, with the context from the stages before it', async () => {
        expect(await pausedRun()).toEqual({
          status: 'paused',
          failure: null,
          output: { ...job.input, bytes: 10 },
          resumeFrom: 'download',
          resumeMidStage: true
        })
      })

      test('runs no later stage, and reports paused as the last status change', async () => {
        await pausedRun()

        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['fetch', 'download'])
        expect(changes.at(-1).status).toBe('paused')
      })

      test('logs the pause at info level, with the stage', async () => {
        await pausedRun()

        expect(store.list().at(-1)).toMatchObject({ level: 'info', context: { stage: 'download' } })
      })
    })

    describe('when its signal aborts with a Cancel while a cancellable stage runs', () => {
      test('resolves as cancelled, runs no later stage, and reports cancelled as the last status change', async () => {
        const pipeline = new Pipeline({ stages: [DownloadStage, CheckStage] })
        const controller = new AbortController()
        const started = new Promise(resolve => { downloadStarted = resolve })
        const running = pipeline.run(job, { logger, onChange, signal: controller.signal })
        await started

        controller.abort(new Cancel())

        expect(await running).toEqual({ status: 'cancelled', failure: null, output: null, resumeFrom: null, resumeMidStage: false })
        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['download'])
        expect(changes.at(-1).status).toBe('cancelled')
      })
    })

    describe('when its signal aborts while a stage that does not allow it runs', () => {
      test('lets the stage finish, then stops before the next one, to resume at its start', async () => {
        const pipeline = new Pipeline({ stages: [FetchStage, SendStage, CheckStage] })
        const controller = new AbortController()
        const running = pipeline.run(job, { logger, onChange, signal: controller.signal })
        await new Promise(resolve => setImmediate(resolve))

        controller.abort(new Pause())
        finishSending()

        expect(await running).toMatchObject({ status: 'paused', output: { ...job.input, bytes: 10 }, resumeFrom: 'check', resumeMidStage: false })
        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['fetch', 'send'])
      })
    })

    describe('when started from a stage', () => {
      test('runs only that stage and the ones after it', async () => {
        const pipeline = new Pipeline({ stages: [FetchStage, InspectStage, CheckStage] })

        const outcome = await pipeline.run({ id: 'attempt-1', input: { ...job.input, bytes: 10 } }, { logger, onChange, from: 'inspect' })

        expect(events.filter(([kind]) => kind === 'ran').map(([, name]) => name)).toEqual(['inspect', 'check'])
        expect(outcome.status).toBe('succeeded')
      })

      test('tells that stage it is resuming when it was paused in the middle of it', async () => {
        const pipeline = new Pipeline({ stages: [FetchStage, DownloadStage, CheckStage] })

        const outcome = await pipeline.run(job, { logger, onChange, from: 'download', resuming: true })

        expect(events.filter(([kind]) => kind === 'ran')).toEqual([
          ['ran', 'download', { resuming: true }],
          ['ran', 'check', expect.any(Object)]
        ])
        expect(outcome.status).toBe('succeeded')
      })

      test('keeps it to resume in the middle when paused again before it starts', async () => {
        const pipeline = new Pipeline({ stages: [FetchStage, DownloadStage, CheckStage] })
        const controller = new AbortController()
        controller.abort(new Pause())

        const outcome = await pipeline.run(job, { logger, onChange, signal: controller.signal, from: 'download', resuming: true })

        expect(outcome).toMatchObject({ status: 'paused', resumeFrom: 'download', resumeMidStage: true })
        expect(events.filter(([kind]) => kind === 'ran')).toEqual([])
      })
    })

    test('logs progress at debug level at most every 10% of a stage', async () => {
      const pipeline = new Pipeline({ stages: [ProgressStage] })
      const onProgress = jest.fn()

      await pipeline.run(job, { logger, onChange, onProgress })

      expect(onProgress).toHaveBeenCalledTimes(100)
      expect(store.list().filter(log => log.level === 'debug')).toHaveLength(10)
    })

    test("never logs the job's input values", async () => {
      const pipelines = [
        new Pipeline({ stages: [FetchStage, InspectStage, CheckStage] }),
        new Pipeline({ stages: [FetchStage, CheckStage] }),
        new Pipeline({ stages: [BrokenStage] })
      ]

      await Promise.all([
        pipelines[0].run(job, { logger, onChange }),
        pipelines[1].run({ id: 'attempt-2', input: { ...job.input, sizeLimit: 5 } }, { logger, onChange }),
        pipelines[2].run(job, { logger, onChange })
      ])

      const logged = store.list().map(log => `${log.content} ${JSON.stringify(log.context)}`)
      expect(logged.length).toBeGreaterThan(0)
      logged.forEach(line => {
        expect(line).not.toContain(LINK)
        expect(line).not.toContain(DOCUMENT_NAME)
      })
    })
  })

  describe('#validateInterruption', () => {
    const pipeline = new Pipeline({ stages: [DownloadStage, SendStage] })

    test('accepts a pause or a cancel while a stage that allows it runs', () => {
      expect(() => pipeline.validateInterruption(new Pause(), 'running:download')).not.toThrow()
      expect(() => pipeline.validateInterruption(new Cancel(), 'running:download')).not.toThrow()
    })

    test('refuses a pause or a cancel while a stage that does not allow it runs, naming the stage', () => {
      expect(() => pipeline.validateInterruption(new Pause(), 'running:send'))
        .toThrow(expect.objectContaining({ name: 'InterruptionRefusedError', stage: 'send' }))
      expect(() => pipeline.validateInterruption(new Cancel(), 'running:send')).toThrow(InterruptionRefusedError)
    })

    test('accepts or refuses one while the job waits to retry a stage, as while it runs', () => {
      expect(() => pipeline.validateInterruption(new Pause(), 'retrying:download')).not.toThrow()
      expect(() => pipeline.validateInterruption(new Cancel(), 'retrying:send'))
        .toThrow(expect.objectContaining({ name: 'InterruptionRefusedError', stage: 'send' }))
    })

    test('accepts one while no stage runs', () => {
      expect(() => pipeline.validateInterruption(new Pause(), 'succeeded')).not.toThrow()
      expect(() => pipeline.validateInterruption(new Pause(), null)).not.toThrow()
    })
  })
})
