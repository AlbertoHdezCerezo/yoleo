import { jest } from '@jest/globals'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseStage, Cancel, Pause, Pipeline } from '../../../src/lib/pipeline/index.js'
import { RETRY_DELAYS_MS, wait } from '../../../src/lib/pipeline/retries.js'

const LINK = 'https://example.com/private-notes.pdf'

// What the fake stages ran, in order: [stage, context].
let runs

/**
 * A stage that fails for a transient reason as many times as asked, then
 * returns `{ [name]: 'done' }`; or, with `reason`, fails for that reason on
 * every run.
 *
 * @param {string} name
 * @param {object} options
 * @param {number} [options.failures] how many runs fail for NO_CONNECTION before one returns
 * @param {string} [options.reason] a reason it always fails for instead: NOT_FOUND, or INTERNAL to throw a bug
 * @param {boolean} [options.pausable] whether a job may be paused while it runs
 * @param {boolean} [options.cancellable] whether a job may be cancelled while it runs
 */
function flakyStage (name, { failures = 0, reason = 'NO_CONNECTION', pausable = false, cancellable = false } = {}) {
  let failuresLeft = failures

  return class extends BaseStage {
    static {
      this.named(name)
      this.label(`Doing ${name}`)
      this.fails('NO_CONNECTION', { retryable: true, transient: true })
      this.fails('NOT_FOUND', { retryable: false })
      if (pausable) this.pausable()
      if (cancellable) this.cancellable()
    }

    async run (context) {
      runs.push([name, context])
      if (reason === 'INTERNAL') throw new TypeError(`could not read ${context.link}`)
      if (reason !== 'NO_CONNECTION') throw this.failure(reason, { status: 404 })
      if (failuresLeft-- > 0) throw this.failure('NO_CONNECTION', { status: 503 })
      return { [name]: 'done' }
    }
  }
}

describe('RETRY_DELAYS_MS', () => {
  test('waits 2, 5 and 10 s before the three retries', () => {
    expect(RETRY_DELAYS_MS).toEqual([2000, 5000, 10000])
  })
})

describe('wait', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  test('resolves once the milliseconds have passed', async () => {
    const resolved = jest.fn()

    const waiting = wait(2000, new AbortController().signal).then(resolved)
    await jest.advanceTimersByTimeAsync(1999)
    expect(resolved).not.toHaveBeenCalled()

    await jest.advanceTimersByTimeAsync(1)
    await waiting
    expect(resolved).toHaveBeenCalled()
  })

  test('rejects with the reason at once when its signal aborts', async () => {
    const controller = new AbortController()
    const waiting = wait(2000, controller.signal)
    const pause = new Pause()

    controller.abort(pause)

    await expect(waiting).rejects.toBe(pause)
    expect(jest.getTimerCount()).toBe(0)
  })

  test('rejects with the reason at once when its signal has already aborted', async () => {
    const cancel = new Cancel()

    await expect(wait(2000, AbortSignal.abort(cancel))).rejects.toBe(cancel)
    expect(jest.getTimerCount()).toBe(0)
  })
})

describe('Pipeline', () => {
  let store, logger, changes, onChange, delays, fakeWait

  const job = { id: 'attempt-1', input: { link: LINK } }

  beforeEach(() => {
    runs = []
    changes = []
    delays = []
    store = new MemoryLogStore()
    logger = new Logger({ store })
    onChange = async (change) => { changes.push(change) }
    fakeWait = async (ms) => { delays.push(ms) }
  })

  describe('#run', () => {
    describe('when a stage fails for a transient reason, then returns', () => {
      const run = () => new Pipeline({ stages: [flakyStage('fetch'), flakyStage('send', { failures: 1 })], wait: fakeWait })
        .run(job, { logger, onChange })

      test('succeeds, with what every stage returned', async () => {
        expect(await run()).toMatchObject({ status: 'succeeded', failure: null, output: { ...job.input, fetch: 'done', send: 'done' } })
      })

      test('reports retrying the stage with the retry, then running it again', async () => {
        await run()

        expect(changes.map(({ status, retry }) => [status, retry])).toEqual([
          ['running:fetch', 0],
          ['running:send', 0],
          ['retrying:send', 1],
          ['running:send', 1],
          ['succeeded', 0]
        ])
        expect(changes.find(change => change.status === 'retrying:send')).toMatchObject({ label: 'Doing send', failure: null })
      })

      test('runs the stage again with the same context, and no earlier stage again', async () => {
        await run()

        expect(runs).toEqual([
          ['fetch', job.input],
          ['send', { ...job.input, fetch: 'done' }],
          ['send', { ...job.input, fetch: 'done' }]
        ])
      })

      test('waits the first delay before the retry', async () => {
        await run()

        expect(delays).toEqual([RETRY_DELAYS_MS[0]])
      })

      test('awaits the retrying status before it waits', async () => {
        const order = []
        const slowOnChange = async ({ status }) => {
          await new Promise(resolve => setTimeout(resolve, 5))
          order.push(status)
        }
        const recordingWait = async () => { order.push('waited') }

        await new Pipeline({ stages: [flakyStage('send', { failures: 1 })], wait: recordingWait }).run(job, { logger, onChange: slowOnChange })

        expect(order).toEqual(['running:send', 'retrying:send', 'waited', 'running:send', 'succeeded'])
      })

      test('logs the retried failure as a warning, and the retry run with its number', async () => {
        await run()

        expect(store.list().filter(log => log.context.stage === 'send').map(log => [log.level, log.context])).toEqual([
          ['info', { stage: 'send' }],
          ['warn', { stage: 'send', reason: 'NO_CONNECTION', retry: 1 }],
          ['info', { stage: 'send', retry: 1 }],
          ['info', { stage: 'send', retry: 1 }]
        ])
      })
    })

    describe('when every retry fails for a transient reason', () => {
      const run = () => new Pipeline({ stages: [flakyStage('fetch'), flakyStage('send', { failures: 4 })], wait: fakeWait })
        .run(job, { logger, onChange })

      test('fails with the last failure, after three retries', async () => {
        expect(await run()).toMatchObject({
          status: 'failed',
          failure: { stage: 'send', reason: 'NO_CONNECTION', retryable: true, transient: true, retries: 3, details: { status: 503 } },
          output: null
        })
      })

      test('runs the stage four times, waiting 2, 5 and 10 s before the retries', async () => {
        await run()

        expect(runs.map(([name]) => name)).toEqual(['fetch', 'send', 'send', 'send', 'send'])
        expect(delays).toEqual([2000, 5000, 10000])
      })

      test('reports each retry, then the failure', async () => {
        await run()

        expect(changes.map(({ status, retry }) => [status, retry])).toEqual([
          ['running:fetch', 0],
          ['running:send', 0],
          ['retrying:send', 1], ['running:send', 1],
          ['retrying:send', 2], ['running:send', 2],
          ['retrying:send', 3], ['running:send', 3],
          ['failed', 0]
        ])
        expect(changes.at(-1).failure).toMatchObject({ reason: 'NO_CONNECTION', retries: 3 })
      })

      test('logs a warning per retry, and the final failure with the retries made', async () => {
        await run()

        expect(store.list().filter(log => log.level === 'warn').map(log => log.context.retry)).toEqual([1, 2, 3])
        expect(store.list().at(-1)).toMatchObject({ level: 'error', context: { stage: 'send', reason: 'NO_CONNECTION', retries: 3 } })
      })

      test("never logs the job's input values", async () => {
        await run()

        store.list().forEach(log => expect(`${log.content} ${JSON.stringify(log.context)}`).not.toContain(LINK))
      })
    })

    describe('when a retry fails for a reason that is not transient', () => {
      test('fails at once with that reason, after the retries made', async () => {
        let failures = 1
        class SendStage extends BaseStage {
          static {
            this.named('send')
            this.fails('NO_CONNECTION', { retryable: true, transient: true })
            this.fails('ACCESS_LOST', { retryable: true })
          }

          async run () {
            runs.push(['send'])
            if (failures-- > 0) throw this.failure('NO_CONNECTION')
            throw this.failure('ACCESS_LOST')
          }
        }

        const outcome = await new Pipeline({ stages: [SendStage], wait: fakeWait }).run(job, { logger, onChange })

        expect(outcome.failure).toMatchObject({ reason: 'ACCESS_LOST', transient: false, retries: 1 })
        expect(runs).toHaveLength(2)
      })
    })

    describe.each([
      ['a reason that is not transient', 'NOT_FOUND'],
      ['an unexpected error (INTERNAL)', 'INTERNAL']
    ])('when a stage fails for %s', (_, reason) => {
      test('fails at once, with no retry', async () => {
        const outcome = await new Pipeline({ stages: [flakyStage('fetch', { reason })], wait: fakeWait }).run(job, { logger, onChange })

        expect(outcome.failure).toMatchObject({ stage: 'fetch', reason, transient: false, retries: 0 })
        expect(runs).toHaveLength(1)
        expect(delays).toEqual([])
        expect(changes.map(change => change.status)).toEqual(['running:fetch', 'failed'])
      })
    })

    describe('when two stages fail for transient reasons', () => {
      test('gives each stage its own three retries', async () => {
        const stages = [flakyStage('fetch', { failures: 2 }), flakyStage('send', { failures: 3 })]

        const outcome = await new Pipeline({ stages, wait: fakeWait }).run(job, { logger, onChange })

        expect(outcome.status).toBe('succeeded')
        expect(runs.map(([name]) => name)).toEqual(['fetch', 'fetch', 'fetch', 'send', 'send', 'send', 'send'])
        expect(delays).toEqual([2000, 5000, 2000, 5000, 10000])
      })
    })

    describe('while the job waits to retry a stage, with the default wait', () => {
      let controller

      const run = (stages) => new Pipeline({ stages }).run(job, { logger, onChange, signal: controller.signal })
      // Lets the first retry's wait run for 1 s of its 2 s.
      const waitOneSecond = () => jest.advanceTimersByTimeAsync(1000)

      beforeEach(() => {
        jest.useFakeTimers()
        controller = new AbortController()
      })

      afterEach(() => jest.useRealTimers())

      describe('when its signal aborts with a pause the stage allows', () => {
        const stages = () => [flakyStage('fetch'), flakyStage('send', { failures: 1, pausable: true })]

        test('stops at once, paused at the start of the stage', async () => {
          const running = run(stages())
          await waitOneSecond()
          const pausedAt = jest.now()

          controller.abort(new Pause())
          const outcome = await running

          expect(outcome).toMatchObject({ status: 'paused', output: { ...job.input, fetch: 'done' }, resumeFrom: 'send', resumeMidStage: false })
          expect(jest.now()).toBe(pausedAt)
          expect(jest.getTimerCount()).toBe(0)
          expect(runs.map(([name]) => name)).toEqual(['fetch', 'send'])
          expect(changes.map(change => change.status)).toEqual(['running:fetch', 'running:send', 'retrying:send', 'paused'])
        })

        test('runs the stage again from its start when resumed', async () => {
          const resumedStages = stages()
          const running = run(resumedStages)
          await waitOneSecond()
          controller.abort(new Pause())
          const { output, resumeFrom, resumeMidStage } = await running

          const outcome = await new Pipeline({ stages: resumedStages })
            .run({ id: job.id, input: output }, { logger, onChange, from: resumeFrom, resuming: resumeMidStage })

          expect(outcome).toMatchObject({ status: 'succeeded', output: { ...job.input, fetch: 'done', send: 'done' } })
          expect(runs.map(([name]) => name)).toEqual(['fetch', 'send', 'send'])
        })
      })

      describe('when its signal aborts with a cancel the stage allows', () => {
        test('stops at once, cancelled, with no further retry', async () => {
          const running = run([flakyStage('send', { failures: 1, cancellable: true })])
          await waitOneSecond()
          const cancelledAt = jest.now()

          controller.abort(new Cancel())
          const outcome = await running

          expect(outcome).toMatchObject({ status: 'cancelled', output: null })
          expect(jest.now()).toBe(cancelledAt)
          expect(jest.getTimerCount()).toBe(0)
          expect(runs.map(([name]) => name)).toEqual(['send'])
          expect(changes.map(change => change.status)).toEqual(['running:send', 'retrying:send', 'cancelled'])
        })
      })

      describe('when its signal aborts with an interruption the stage does not allow', () => {
        test('waits to the end, runs the stage again, then stops before the next one', async () => {
          const running = run([flakyStage('send', { failures: 1 }), flakyStage('confirm')])
          await waitOneSecond()

          controller.abort(new Pause())
          await jest.advanceTimersByTimeAsync(999)
          expect(runs.map(([name]) => name)).toEqual(['send'])

          await jest.advanceTimersByTimeAsync(1)
          expect(await running).toMatchObject({ status: 'paused', resumeFrom: 'confirm', resumeMidStage: false })
          expect(runs.map(([name]) => name)).toEqual(['send', 'send'])
        })
      })
    })

    describe('when its signal aborts during a replaced wait that ignores it', () => {
      test('stops before the stage runs again, to resume at its start', async () => {
        const controller = new AbortController()
        const pausingWait = async () => controller.abort(new Pause())
        const stages = [flakyStage('fetch'), flakyStage('send', { failures: 1, pausable: true })]

        const outcome = await new Pipeline({ stages, wait: pausingWait }).run(job, { logger, onChange, signal: controller.signal })

        expect(outcome).toMatchObject({ status: 'paused', resumeFrom: 'send', resumeMidStage: false })
        expect(runs.map(([name]) => name)).toEqual(['fetch', 'send'])
      })
    })
  })
})
