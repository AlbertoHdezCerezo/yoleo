import { IDBFactory } from 'fake-indexeddb'

import { Job } from '../../../src/app/models/job.js'
import { BackgroundWorker } from '../../../src/app/workers/background_worker.js'
import { Lane } from '../../../src/app/workers/lane.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseModel } from '../../../src/lib/model/index.js'
import { BaseStage, Pipeline } from '../../../src/lib/pipeline/index.js'
import { Database } from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/private-notes.pdf'
const FETCH_CONCURRENCY = 3
const SEND_CONCURRENCY = 1
// The vault answers asynchronously: how many turns of the event loop a condition may take to hold.
const MOST_TURNS = 200

/**
 * Stages that run until the test finishes them: which jobs are in each stage,
 * and the most there ever were at once.
 */
class StageControl {
  #finishers = new Map()
  #running = new Map()
  #mostRunning = new Map()

  async run (stage, name) {
    this.#running.set(stage, [...this.running(stage), name])
    this.#mostRunning.set(stage, Math.max(this.mostRunning(stage), this.running(stage).length))
    try {
      return await new Promise((resolve, reject) => this.#finishers.set(`${stage} ${name}`, { resolve, reject }))
    } finally {
      this.#running.set(stage, this.running(stage).filter(running => running !== name))
    }
  }

  finish (stage, name, result = {}) {
    this.#finishers.get(`${stage} ${name}`).resolve(result)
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
}

let control

class FetchStage extends BaseStage {
  static {
    this.named('fetch')
  }

  async run ({ name }) {
    return control.run('fetch', name)
  }
}

class SendStage extends BaseStage {
  static {
    this.named('send')
  }

  async run ({ name }) {
    return control.run('send', name)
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

    test('records a job that gets through its last lane as succeeded, and frees its slot', async () => {
      await queue('a')
      await queue('b')
      await worker.pull()
      await eventually(() => control.running('fetch').length === 2)
      control.finish('fetch', 'a')
      control.finish('fetch', 'b')
      await eventually(() => control.running('send').length === 1)

      const [first] = control.running('send')
      control.finish('send', first)

      await eventually(async () => (await jobNamed(first)).status === 'succeeded')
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
})
