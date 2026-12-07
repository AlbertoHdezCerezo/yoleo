import { jest } from '@jest/globals'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseStage, Pause, Pipeline } from '../../../src/lib/pipeline/index.js'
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
 */
function flakyStage (name, { failures = 0, reason = 'NO_CONNECTION', pausable = false } = {}) {
  let failuresLeft = failures

  return class extends BaseStage {
    static {
      this.named(name)
      this.label(`Doing ${name}`)
      this.fails('NO_CONNECTION', { retryable: true, transient: true })
      this.fails('NOT_FOUND', { retryable: false })
      if (pausable) this.pausable()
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
  afterEach(() => jest.useRealTimers())

  test('resolves once the milliseconds have passed', async () => {
    jest.useFakeTimers()
    const resolved = jest.fn()

    const waiting = wait(2000).then(resolved)
    await jest.advanceTimersByTimeAsync(1999)
    expect(resolved).not.toHaveBeenCalled()

    await jest.advanceTimersByTimeAsync(1)
    await waiting
    expect(resolved).toHaveBeenCalled()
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

    describe('when its signal aborts while the job waits to retry a stage that allows it', () => {
      test('stops before the stage runs again, to resume at its start', async () => {
        const controller = new AbortController()
        const pausingWait = async () => controller.abort(new Pause())

        const stages = [flakyStage('fetch'), flakyStage('send', { failures: 1, pausable: true })]

        const outcome = await new Pipeline({ stages, wait: pausingWait }).run(job, { logger, onChange, signal: controller.signal })

        expect(outcome).toMatchObject({ status: 'paused', output: { ...job.input, fetch: 'done' }, resumeFrom: 'send', resumeMidStage: false })
        expect(runs.map(([name]) => name)).toEqual(['fetch', 'send'])
        expect(changes.map(change => change.status)).toEqual(['running:fetch', 'running:send', 'retrying:send', 'paused'])
      })
    })

    describe('when its signal aborts while the job waits to retry a stage that does not allow it', () => {
      test('runs the stage again, then stops before the next one', async () => {
        const controller = new AbortController()
        const pausingWait = async () => controller.abort(new Pause())
        const stages = [flakyStage('send', { failures: 1 }), flakyStage('confirm')]

        const outcome = await new Pipeline({ stages, wait: pausingWait }).run(job, { logger, onChange, signal: controller.signal })

        expect(outcome).toMatchObject({ status: 'paused', resumeFrom: 'confirm', resumeMidStage: false })
        expect(runs.map(([name]) => name)).toEqual(['send', 'send'])
      })
    })
  })
})
