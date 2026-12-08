import { IDBFactory } from 'fake-indexeddb'

import { Notice } from '../../../../src/app/models/notice.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

import { ClearManager } from '../../../../src/app/managers/notices/clear_manager.js'

/** @returns {Promise<Notice>} a notice, saved */
async function storedNotice (overrides = {}) {
  const notice = new Notice({ kind: 'connection', title: 'The reMarkable cloud couldn’t be reached', message: 'Downloads waited.', at: '2026-12-08T09:00:00.000Z', ...overrides })
  await notice.save()
  return notice
}

const storedIds = async () => (await Notice.search()).map(({ id }) => id).sort()

beforeEach(async () => {
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['notices'], indexedDB: new IDBFactory() }))
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
})
afterEach(() => BaseModel.usePublisher(null))

describe('ClearManager', () => {
  describe('.call', () => {
    test('removes every notice, read or not, and gives their ids', async () => {
      const [one, other] = [await storedNotice(), await storedNotice({ read: true })]

      const outcome = await ClearManager.call()

      expect([...outcome.succeeded].sort()).toEqual([one.id, other.id].sort())
      expect(await storedIds()).toEqual([])
    })
  })
})
