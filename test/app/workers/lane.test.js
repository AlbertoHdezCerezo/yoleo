import { IDBFactory } from 'fake-indexeddb'

import { Job } from '../../../src/app/models/job.js'
import { Lane } from '../../../src/app/workers/lane.js'
import { RunningJob } from '../../../src/app/workers/running_job.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { BaseStage, Pipeline } from '../../../src/lib/pipeline/index.js'
import { Database } from '../../../src/lib/storage/index.js'

class SendStage extends BaseStage {
  static { this.named('send') }
}

const pipeline = new Pipeline({ stages: [SendStage] })

describe('Lane', () => {
  describe('constructor', () => {
    test('keeps the name, the pipeline, the concurrency and the next lane', () => {
      const lane = new Lane({ name: 'fetch', pipeline, concurrency: 3, next: 'send' })

      expect(lane).toMatchObject({ name: 'fetch', concurrency: 3, next: 'send' })
      expect(lane.pipeline).toBe(pipeline)
    })

    test('has no next lane when none is given', () => {
      expect(new Lane({ name: 'send', pipeline, concurrency: 1 }).next).toBeNull()
    })
  })

  describe('#hasFreeSlot', () => {
    test('is true while fewer jobs than its concurrency occupy it', () => {
      const lane = new Lane({ name: 'fetch', pipeline, concurrency: 2 })
      expect(lane.hasFreeSlot).toBe(true)

      lane.occupy('attempt-1')
      expect(lane.hasFreeSlot).toBe(true)
    })
  })

  describe('#occupy', () => {
    test('takes a slot for the job, and keeps it as running', () => {
      const lane = new Lane({ name: 'send', pipeline, concurrency: 1 })

      const running = lane.occupy('attempt-1')

      expect(running).toBeInstanceOf(RunningJob)
      expect(lane.hasFreeSlot).toBe(false)
      expect(lane.runningJob('attempt-1')).toBe(running)
    })
  })

  describe('#release', () => {
    test("frees the job's slot, and only that one", () => {
      const lane = new Lane({ name: 'fetch', pipeline, concurrency: 2 })
      lane.occupy('attempt-1')
      lane.occupy('attempt-2')

      lane.release('attempt-1')
      expect(lane.hasFreeSlot).toBe(true)

      lane.occupy('attempt-3')
      expect(lane.hasFreeSlot).toBe(false)
    })

    test('tells the running job its slot is freed, and forgets it', async () => {
      const lane = new Lane({ name: 'send', pipeline, concurrency: 1 })
      const running = lane.occupy('attempt-1')

      lane.release('attempt-1')

      await expect(running.freed).resolves.toBeUndefined()
      expect(lane.runningJob('attempt-1')).toBeNull()
    })

    test('does nothing for a job that holds no slot', () => {
      const lane = new Lane({ name: 'send', pipeline, concurrency: 1 })

      expect(() => lane.release('attempt-1')).not.toThrow()
    })
  })

  describe('#runningJob', () => {
    test('is null for a job that is not running in the lane', () => {
      expect(new Lane({ name: 'send', pipeline, concurrency: 1 }).runningJob('attempt-1')).toBeNull()
    })
  })

  describe('#nextJob', () => {
    beforeEach(async () => {
      const database = await Database.open({ version: 1, stores: ['jobs'], indexedDB: new IDBFactory() })
      BaseModel.useDatabase(database)
    })

    test('is the pending job whose turn it is in this lane', async () => {
      const job = new Job({ type: 'download', lane: 'send', input: {}, queuedAt: '2026-12-06T10:00:00.000Z' })
      await job.save()
      await new Job({ type: 'download', lane: 'fetch', input: {}, queuedAt: '2026-12-06T09:00:00.000Z' }).save()

      expect((await new Lane({ name: 'send', pipeline, concurrency: 1 }).nextJob()).id).toBe(job.id)
    })
  })
})
