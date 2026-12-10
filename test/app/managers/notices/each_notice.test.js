import { IDBFactory } from 'fake-indexeddb'

import { Notice } from '../../../../src/app/models/notice.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

import { eachNotice } from '../../../../src/app/managers/notices/each_notice.js'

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

describe('eachNotice', () => {
  test('does the work to each notice in turn, and gives the notices', async () => {
    const [one, other] = [await storedNotice(), await storedNotice()]
    const worked = []

    const notices = await eachNotice([one.id, other.id], async notice => worked.push(notice.id))

    expect(worked).toEqual([one.id, other.id])
    notices.forEach(notice => expect(notice).toBeInstanceOf(Notice))
    expect(notices.map(({ id }) => id)).toEqual([one.id, other.id])
  })

  test('skips a notice that is gone, and goes on with the others', async () => {
    const notice = await storedNotice()

    const notices = await eachNotice(['notice-gone', notice.id], async () => {})

    expect(notices.map(({ id }) => id)).toEqual([notice.id])
  })

  test('lets any other error through', async () => {
    const notice = await storedNotice()

    await expect(eachNotice([notice.id], async () => { throw new TypeError('a bug') })).rejects.toBeInstanceOf(TypeError)
  })
})
