import { IDBFactory } from 'fake-indexeddb'

import { Job } from '../../../src/app/models/job.js'
import { BackgroundWorker } from '../../../src/app/workers/background_worker.js'
import { Lane } from '../../../src/app/workers/lane.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { BaseStage, InterruptionRefusedError, Pipeline } from '../../../src/lib/pipeline/index.js'
import { Database, RecordNotFoundError } from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/private-notes.pdf'
const FETCH_CONCURRENCY = 3
const SEND_CONCURRENCY = 1
// The vault answers asynchronously: how many turns of the event loop a condition may take to hold.
const MOST_TURNS = 200

/**
 * Stages that run until the test finishes them, or their signal aborts: which
 * jobs are in each stage, the most there ever were at once, and every run.
 */
class StageControl {
  #finishers = new Map()
  #reporters = new Map()
  #running = new Map()
  #mostRunning = new Map()
  #runs = []

  async run (stage, name, { signal, resuming, onProgress }) {
    this.#runs.push({ stage, name, resuming })
    this.#reporters.set(`${stage} ${name}`, onProgress)
    this.#running.set(stage, [...this.running(stage), name])
    this.#mostRunning.set(stage, Math.max(this.mostRunning(stage), this.running(stage).length))
    try {
      return await new Promise((resolve, reject) => {
        this.#finishers.set(`${stage} ${name}`, { resolve, reject })
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    } finally {
      this.#running.set(stage, this.running(stage).filter(running => running !== name))
    }
  }

  finish (stage, name, result = {}) {
    this.#finishers.get(`${stage} ${name}`).resolve(result)
  }

  report (stage, name, progress) {
    this.#reporters.get(`${stage} ${name}`)(progress)
  }

  fail (stage, name) {
    this.#finishers.get(`${stage} ${name}`).reject(new TypeError('the stage broke'))
  }

  running (stage) {
    return this.#running.get(stage) ?? []
  }

  mostRunning (stage) {
    return this.#mostRunning.get(stage) ?? 0
  }

  runsOf (name) {
    return this.#runs.filter(run => run.name === name)
  }
}

let control

class FetchStage extends BaseStage {
  static {
    this.named('fetch')
    this.pausable()
    this.cancellable()
  }

  async run ({ name }, tools) {
    return control.run('fetch', name, tools)
  }
}

// Neither pausable nor cancellable: it ignores its signal.
class SendStage extends BaseStage {
  static {
    this.named('send')
  }

  async run ({ name }, { resuming }) {
    return control.run('send', name, { signal: new AbortController().signal, resuming })
  }
}

/** Resolves once `condition()` holds, letting the event loop turn in between; fails after MOST_TURNS. */
async function eventually (condition, turns = MOST_TURNS) {
  if (await condition()) return
  if (turns === 0) throw new Error('the condition never held')

  await new Promise(resolve => setImmediate(resolve))
  return eventually(condition, turns - 1)
}

/** @returns {Promise<Job>} the stored job with that name */
async function jobNamed (name) {
  const jobs = await Job.search()
  return jobs.find(job => job.input.name === name)
}

/** @returns {Promise<string>} the id of the stored job with that name */
async function idOf (name) {
  return (await jobNamed(name)).id
}

describe('BackgroundWorker', () => {
  let store, worker, queued

  const fetching = () => new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage] }), concurrency: FETCH_CONCURRENCY, next: 'send' })
  const sending = () => new Lane({ name: 'send', pipeline: new Pipeline({ stages: [SendStage] }), concurrency: SEND_CONCURRENCY })

  const queue = async (name, { priority = 0 } = {}) => {
    const queuedAt = new Date(Date.UTC(2026, 11, 6, 10, 0, queued++)).toISOString()
    await new Job({ type: 'download', lane: 'fetch', priority, input: { name, link: LINK }, queuedAt }).save()
  }

  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['jobs'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
    control = new StageControl()
    store = new MemoryLogStore()
    queued = 0
    worker = new BackgroundWorker({ lanes: [fetching(), sending()], logger: new Logger({ store, context: { area: 'downloads' } }) })
  })

  describe('constructor', () => {
    // The job as stored when onJobChange hears of it: its lane, status and step.
    const hearing = changes => async job => {
      const { lane, status, step } = await Job.find(job.id)
      changes.push([lane, status, step])
    }

    test('tells onJobChange of every change to a job, once it is saved, through both lanes', async () => {
      const changes = []
      const heard = new BackgroundWorker({ lanes: [fetching(), sending()], logger: new Logger({ store }), onJobChange: hearing(changes) })
      await queue('a')

      await heard.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))
      control.finish('send', 'a')
      await eventually(() => changes.at(-1)?.[1] === 'succeeded')

      expect(changes).toEqual([
        ['fetch', 'running', null],
        ['fetch', 'running', 'running:fetch'],
        ['fetch', 'running', 'succeeded'],
        ['send', 'pending', null],
        ['send', 'running', null],
        ['send', 'running', 'running:send'],
        ['send', 'running', 'succeeded'],
        ['send', 'succeeded', 'succeeded']
      ])
    })

    test('tells onJobChange of a waiting job paused, resumed and cancelled', async () => {
      const changes = []
      const idle = new BackgroundWorker({ lanes: [], logger: new Logger({ store }), onJobChange: hearing(changes) })
      await queue('a')
      const id = await idOf('a')

      await idle.pause(id)
      await idle.resume(id)
      await idle.cancel(id)

      expect(changes.map(([, status]) => status)).toEqual(['paused', 'pending', 'cancelled'])
    })

    test("logs a job's lines, its stages' among them, to the logger jobLogger gives for it", async () => {
      const own = new MemoryLogStore()
      const following = new BackgroundWorker({
        lanes: [fetching(), sending()],
        logger: new Logger({ store }),
        jobLogger: job => new Logger({ store: own, context: { of: job.input.name } })
      })
      await queue('a')

      await following.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => own.list().some(log => log.content.startsWith('send')))

      expect(own.list().map(log => log.context.of)).not.toContain(undefined)
      expect(store.list()).toEqual([])
    })

    test("logs a job's lines to the worker's own logger when jobLogger gives null", async () => {
      const following = new BackgroundWorker({ lanes: [fetching(), sending()], logger: new Logger({ store }), jobLogger: () => null })
      await queue('a')
      const id = await idOf('a')

      await following.pull()
      await eventually(() => control.running('fetch').includes('a'))

      expect(store.list()).toContainEqual(expect.objectContaining({ context: expect.objectContaining({ jobId: id, lane: 'fetch' }) }))
    })

    test("logs a job's lines to the worker's own logger, with a warning, when jobLogger throws", async () => {
      const following = new BackgroundWorker({
        lanes: [fetching(), sending()],
        logger: new Logger({ store }),
        jobLogger: () => { throw new TypeError('no attempt') }
      })
      await queue('a')
      const id = await idOf('a')

      await following.pull()
      await eventually(() => control.running('fetch').includes('a'))

      expect(store.list()).toContainEqual(expect.objectContaining({ level: 'warn', context: { jobId: id, lane: 'fetch' } }))
      expect(store.list()).toContainEqual(expect.objectContaining({ level: 'info', context: expect.objectContaining({ jobId: id, lane: 'fetch' }) }))
    })

    test('logs what onJobChange throws at error level, with the job id and lane, and the job goes on', async () => {
      const deaf = new BackgroundWorker({
        lanes: [fetching(), sending()],
        logger: new Logger({ store }),
        onJobChange: () => { throw new TypeError('the listener broke') }
      })
      await queue('a')
      const id = await idOf('a')

      await deaf.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))

      expect(store.list()).toContainEqual(expect.objectContaining({ level: 'error', context: { jobId: id, lane: 'fetch' } }))
      store.list().forEach(log => expect(`${log.content} ${JSON.stringify(log.context)}`).not.toContain(LINK))
    })
  })

  describe('#pull', () => {
    test('starts as many pending jobs in a lane as its concurrency, and records them as running', async () => {
      await Promise.all(['a', 'b', 'c', 'd'].map(name => queue(name)))

      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)

      expect((await Job.findByStatus('running')).map(job => job.input.name).sort()).toEqual(['a', 'b', 'c'])
      expect((await jobNamed('d')).status).toBe('pending')
    })

    test('starts the next pending job when a slot frees, the highest priority first', async () => {
      await queue('a')
      await queue('b')
      await queue('c')
      await queue('d')
      await queue('urgent', { priority: 1 })

      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)
      expect(control.running('fetch').sort()).toEqual(['a', 'b', 'urgent'])

      control.finish('fetch', 'a')
      await eventually(() => control.running('fetch').includes('c'))
      expect((await jobNamed('d')).status).toBe('pending')
    })

    test('moves a job that gets through a lane to the next one, pending, with what the lane handed on', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))

      control.finish('fetch', 'a', { format: 'pdf' })
      await eventually(() => control.running('send').includes('a'))

      expect(await jobNamed('a')).toMatchObject({ lane: 'send', status: 'running', input: { name: 'a', link: LINK, format: 'pdf' } })
    })

    test('runs jobs in different lanes at the same time, never more than each lane allows: one sending while three fetch', async () => {
      await Promise.all(['a', 'b', 'c', 'd', 'e'].map(name => queue(name)))
      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)

      control.running('fetch').forEach(name => control.finish('fetch', name))
      await eventually(() => control.running('send').length === 1 && control.running('fetch').length === 2)

      expect(control.mostRunning('fetch')).toBe(FETCH_CONCURRENCY)
      expect(control.mostRunning('send')).toBe(SEND_CONCURRENCY)
      expect((await Job.search({ lane: 'send', status: 'pending' }))).toHaveLength(2)
    })

    test('records a job that gets through its last lane as succeeded, with what the lane handed on, and frees its slot', async () => {
      await queue('a')
      await queue('b')
      await worker.pull()
      await eventually(() => control.running('fetch').length === 2)
      control.finish('fetch', 'a')
      control.finish('fetch', 'b')
      await eventually(() => control.running('send').length === 1)

      const [first] = control.running('send')
      control.finish('send', first, { documentId: 'document-fixture' })

      await eventually(async () => (await jobNamed(first)).status === 'succeeded')
      expect((await jobNamed(first)).output).toMatchObject({ name: first, documentId: 'document-fixture' })
      await eventually(() => control.running('send').length === 1 && control.running('send')[0] !== first)
    })

    test("records every status the lane's pipeline reports as the job's step", async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))

      expect((await jobNamed('a')).step).toBe('running:fetch')
    })

    test('records a job that fails as failed, with why, and lets the next one in', async () => {
      await Promise.all(['a', 'b', 'c', 'd'].map(name => queue(name)))
      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)

      control.fail('fetch', 'a')
      await eventually(() => control.running('fetch').includes('d'))

      expect(await jobNamed('a')).toMatchObject({ status: 'failed', lane: 'fetch', failure: { stage: 'fetch', reason: 'INTERNAL', retryable: false } })
    })

    test('never starts a job twice when pulled several times at once', async () => {
      await Promise.all(['a', 'b'].map(name => queue(name)))

      await Promise.all([worker.pull(), worker.pull(), worker.pull()])
      await eventually(() => control.running('fetch').length === 2)

      expect(control.running('fetch').sort()).toEqual(['a', 'b'])
    })

    test('leaves the jobs pending when no lane has a free slot', async () => {
      await queue('a')
      const busy = new BackgroundWorker({ lanes: [], logger: new Logger({ store }) })

      await busy.pull()

      expect((await jobNamed('a')).status).toBe('pending')
    })

    test("logs each job's stages with its id and lane, never its input values", async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))

      const { id } = await jobNamed('a')
      expect(store.list().map(log => [log.context.jobId, log.context.lane])).toEqual(expect.arrayContaining([[id, 'fetch'], [id, 'send']]))
      store.list().forEach(log => expect(`${log.content} ${JSON.stringify(log.context)}`).not.toContain(LINK))
    })
  })

  describe('#pause', () => {
    test('takes a pending job out of the line, so no pull starts it', async () => {
      await queue('a')

      await worker.pause(await idOf('a'))
      await worker.pull()

      expect((await jobNamed('a')).status).toBe('paused')
      expect(control.runsOf('a')).toEqual([])
    })

    test('stops a job running a pausable stage, saves it paused where it stopped, and gives its slot to the next job', async () => {
      await Promise.all(['a', 'b', 'c', 'd'].map(name => queue(name)))
      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)

      await worker.pause(await idOf('a'))

      expect(await jobNamed('a')).toMatchObject({ status: 'paused', lane: 'fetch', step: 'paused', resumeFrom: 'fetch', resumeMidStage: true })
      await eventually(() => control.running('fetch').includes('d'))
      expect(control.running('fetch')).not.toContain('a')
    })

    test('refuses while the job runs a stage that cannot be paused, and changes nothing', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))

      await expect(worker.pause(await idOf('a'))).rejects.toThrow(InterruptionRefusedError)

      expect(await jobNamed('a')).toMatchObject({ status: 'running', lane: 'send' })
      expect(control.running('send')).toEqual(['a'])
    })

    test("pauses a job in the next lane, before it starts, when asked as its lane's last stage ends", async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      const id = await idOf('a')

      control.finish('fetch', 'a', { format: 'pdf' })
      await worker.pause(id)

      expect(await jobNamed('a')).toMatchObject({ status: 'paused', lane: 'send', input: { format: 'pdf' }, resumeFrom: null })
      expect(control.runsOf('a').map(run => run.stage)).toEqual(['fetch'])
    })

    test('is harmless twice', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      const id = await idOf('a')

      await Promise.all([worker.pause(id), worker.pause(id)])
      await worker.pause(id)

      expect(await jobNamed('a')).toMatchObject({ status: 'paused', resumeFrom: 'fetch', resumeMidStage: true })
    })

    test('rejects for a job that does not exist', async () => {
      await expect(worker.pause('missing')).rejects.toThrow(RecordNotFoundError)
    })
  })

  describe('#resume', () => {
    test('runs a job paused in the middle of a stage from that stage, telling it to continue', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      await worker.pause(await idOf('a'))

      await worker.resume(await idOf('a'))
      await eventually(() => control.running('fetch').includes('a'))

      expect(control.runsOf('a').map(run => run.resuming)).toEqual([false, true])
      expect((await jobNamed('a')).status).toBe('running')
    })

    test('runs a job paused while pending from the start of its lane', async () => {
      await queue('a')
      await worker.pause(await idOf('a'))

      await worker.resume(await idOf('a'))
      await eventually(() => control.running('fetch').includes('a'))

      expect(control.runsOf('a').map(run => run.resuming)).toEqual([false])
    })

    test('puts it back in its place in line, with its priority and when it was queued unchanged', async () => {
      await Promise.all(['a', 'b', 'c', 'd', 'e'].map(name => queue(name)))
      const before = await jobNamed('a')
      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)
      await worker.pause(before.id)
      await eventually(() => control.running('fetch').includes('d'))

      await worker.resume(before.id)
      control.finish('fetch', 'b')
      await eventually(() => control.running('fetch').includes('a'))

      expect(await jobNamed('a')).toMatchObject({ priority: before.priority, queuedAt: before.queuedAt })
      expect((await jobNamed('e')).status).toBe('pending')
    })

    test('does nothing to a job that is not paused', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))

      await worker.resume(await idOf('a'))

      expect((await jobNamed('a')).status).toBe('running')
      expect(control.runsOf('a')).toHaveLength(1)
    })
  })

  describe('#cancel', () => {
    test('cancels a pending job, which never starts', async () => {
      await queue('a')

      await worker.cancel(await idOf('a'))
      await worker.pull()

      expect((await jobNamed('a')).status).toBe('cancelled')
      expect(control.runsOf('a')).toEqual([])
    })

    test('cancels a paused job', async () => {
      await queue('a')
      await worker.pause(await idOf('a'))

      await worker.cancel(await idOf('a'))

      expect((await jobNamed('a')).status).toBe('cancelled')
    })

    test('stops a job running a cancellable stage, which goes to no later lane, and gives its slot to the next job', async () => {
      await Promise.all(['a', 'b', 'c', 'd'].map(name => queue(name)))
      await worker.pull()
      await eventually(() => control.running('fetch').length === FETCH_CONCURRENCY)

      await worker.cancel(await idOf('a'))

      expect(await jobNamed('a')).toMatchObject({ status: 'cancelled', lane: 'fetch' })
      await eventually(() => control.running('fetch').includes('d'))
      expect(control.runsOf('a').map(run => run.stage)).toEqual(['fetch'])
    })

    test('refuses while the job runs a stage that cannot be cancelled', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))

      await expect(worker.cancel(await idOf('a'))).rejects.toThrow(InterruptionRefusedError)

      expect((await jobNamed('a')).status).toBe('running')
    })

    test('cancels a job asked to cancel while it was pausing', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      const id = await idOf('a')

      await Promise.all([worker.pause(id), worker.cancel(id)])

      expect((await jobNamed('a')).status).toBe('cancelled')
    })
  })

  describe('logging', () => {
    test('logs a refusal at info level, with the job id, the lane and the stage', async () => {
      await queue('a')
      await worker.pull()
      await eventually(() => control.running('fetch').includes('a'))
      control.finish('fetch', 'a')
      await eventually(() => control.running('send').includes('a'))
      const id = await idOf('a')

      await expect(worker.pause(id)).rejects.toThrow(InterruptionRefusedError)

      expect(store.list().at(-1)).toMatchObject({ level: 'info', context: { jobId: id, lane: 'send', stage: 'send' } })
    })

    test('logs every pause, resume and cancel of a waiting job at info level, with its id and lane, never its input values', async () => {
      await queue('a')
      const id = await idOf('a')
      const idle = new BackgroundWorker({ lanes: [], logger: new Logger({ store }) })

      await idle.pause(id)
      await idle.resume(id)
      await idle.cancel(id)

      expect(store.list().map(({ level, context }) => [level, context.jobId, context.lane])).toEqual([
        ['info', id, 'fetch'],
        ['info', id, 'fetch'],
        ['info', id, 'fetch']
      ])
      store.list().forEach(log => expect(`${log.content} ${JSON.stringify(log.context)}`).not.toContain(LINK))
    })
  })
})
