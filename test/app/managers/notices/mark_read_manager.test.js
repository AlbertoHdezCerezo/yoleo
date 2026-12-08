import { IDBFactory } from 'fake-indexeddb'

import { Notice } from '../../../../src/app/models/notice.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

import { NOT_FOUND_REASON } from '../../../../src/app/managers/notices/each_notice.js'
import { MarkReadManager } from '../../../../src/app/managers/notices/mark_read_manager.js'

/** @returns {Promise<Notice>} a notice, saved */
async function storedNotice (overrides = {}) {
  const notice = new Notice({ kind: 'connection', title: 'The reMarkable cloud couldn’t be reached', message: 'Downloads waited.', at: '2026-12-08T09:00:00.000Z', ...overrides })
  await notice.save()
  return notice
}

const readIds = async () => (await Notice.search({ read: true })).map(({ id }) => id).sort()

beforeEach(async () => {
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['notices'], indexedDB: new IDBFactory() }))
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
})
afterEach(() => BaseModel.usePublisher(null))

describe('MarkReadManager', () => {
  describe('.call', () => {
    test('marks the notices read, and only them', async () => {
      const [one, other] = [await storedNotice(), await storedNotice()]

      const outcome = await MarkReadManager.call([one.id])

      expect(outcome.succeeded).toEqual([one.id])
      expect(await readIds()).toEqual([one.id])
      expect((await Notice.find(other.id)).read).toBe(false)
    })

    test('gives NOT_FOUND for a notice that is gone', async () => {
      const outcome = await MarkReadManager.call(['notice-gone'])

      expect(outcome.failed.map(({ reason }) => reason)).toEqual([NOT_FOUND_REASON])
    })
  })
})
