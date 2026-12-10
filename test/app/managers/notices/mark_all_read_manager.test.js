import { IDBFactory } from 'fake-indexeddb'

import { Notice } from '../../../../src/app/models/notice.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

import { MarkAllReadManager } from '../../../../src/app/managers/notices/mark_all_read_manager.js'

/** @returns {Promise<Notice>} a notice, saved */
async function storedNotice (overrides = {}) {
  const notice = new Notice({ kind: 'connection', title: 'The reMarkable cloud couldn’t be reached', message: 'Downloads waited.', at: '2026-12-08T09:00:00.000Z', ...overrides })
  await notice.save()
  return notice
}

beforeEach(async () => {
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['notices'], indexedDB: new IDBFactory() }))
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
})
afterEach(() => BaseModel.usePublisher(null))

describe('MarkAllReadManager', () => {
  describe('.call', () => {
    test('marks every unread notice read, and gives them', async () => {
      const [one, other] = [await storedNotice(), await storedNotice()]
      await storedNotice({ read: true })

      const notices = await MarkAllReadManager.call()

      expect(notices.map(({ id }) => id).sort()).toEqual([one.id, other.id].sort())
      notices.forEach(notice => expect(notice.read).toBe(true))
      expect(await Notice.search({ read: false })).toEqual([])
    })

    test('gives none when every notice is read', async () => {
      await storedNotice({ read: true })

      expect(await MarkAllReadManager.call()).toEqual([])
    })
  })
})
