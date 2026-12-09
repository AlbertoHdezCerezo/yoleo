import { IDBFactory } from 'fake-indexeddb'

import { Job } from '../../../src/app/models/job.js'
import { WaitQueue } from '../../../src/app/workers/wait_queue.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

async function savedJob ({ name, lane = 'fetch', status = 'pending', priority = 0, queuedAt }) {
  const job = new Job({ type: 'download', lane, status, priority, input: { name }, queuedAt })
  await job.save()
  return job
}

describe('WaitQueue', () => {
  const queue = new WaitQueue({ lane: 'fetch' })

  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['jobs'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
  })

  describe('#next', () => {
    test('is null when no job is pending in the lane', async () => {
      await savedJob({ name: 'a', lane: 'send', queuedAt: '2026-12-06T10:00:00.000Z' })
      await savedJob({ name: 'b', status: 'running', queuedAt: '2026-12-06T10:00:00.000Z' })

      expect(await queue.next()).toBeNull()
    })

    test('is the pending job of the lane queued first', async () => {
      await savedJob({ name: 'second', queuedAt: '2026-12-06T10:00:02.000Z' })
      await savedJob({ name: 'first', queuedAt: '2026-12-06T10:00:01.000Z' })
      await savedJob({ name: 'other lane', lane: 'send', queuedAt: '2026-12-06T10:00:00.000Z' })

      const next = await queue.next()

      expect(next).toBeInstanceOf(Job)
      expect(next.input.name).toBe('first')
    })

    test('puts a higher priority first, however late it was queued', async () => {
      await savedJob({ name: 'early', queuedAt: '2026-12-06T10:00:00.000Z' })
      await savedJob({ name: 'urgent', priority: 1, queuedAt: '2026-12-06T10:00:05.000Z' })

      expect((await queue.next()).input.name).toBe('urgent')
    })
  })
})
