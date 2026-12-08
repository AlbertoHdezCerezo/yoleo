import { IDBFactory } from 'fake-indexeddb'

import { Notice } from '../../../../src/app/models/notice.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

import { ListManager } from '../../../../src/app/managers/notices/list_manager.js'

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

describe('ListManager', () => {
  describe('.call', () => {
    test('gives every notice, newest first, as Notice models', async () => {
      const older = await storedNotice({ at: '2026-12-07T18:30:00.000Z' })
      const newer = await storedNotice({ at: '2026-12-08T10:02:00.000Z' })

      const notices = await ListManager.call()

      expect(notices.map(({ id }) => id)).toEqual([newer.id, older.id])
      notices.forEach(notice => expect(notice).toBeInstanceOf(Notice))
    })
  })
})
