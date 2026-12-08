import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { NOTICE_KINDS, Notice } from '../../../src/app/models/notice.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const noticeValues = (overrides = {}) => ({
  kind: 'failed',
  title: 'Couldn’t send “Board minutes, October”',
  message: 'The website refused access (403).',
  at: '2026-12-08T09:32:00.000Z',
  ...overrides
})

/** @returns {Promise<Notice>} a notice, saved */
async function storedNotice (overrides = {}) {
  const notice = new Notice(noticeValues(overrides))
  await notice.save()
  return notice
}

describe('Notice', () => {
  /** @type {MockApplicationContext} what the notices' events are published through, as a page's context */
  let context

  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['notices'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
    context = new MockApplicationContext({ sender: 'background' })
    BaseModel.usePublisher(context)
  })
  afterEach(() => BaseModel.usePublisher(null))

  /** @returns {Notice[]} the notices `NoticeCreated` carries, as a page hears them */
  const heardCreated = () => {
    const heard = []
    Notice.Events.NoticeCreated.subscribe(context, event => heard.push(event.notice))
    return heard
  }

  describe('constructor', () => {
    test('starts unread', () => {
      expect(new Notice(noticeValues()).read).toBe(false)
    })

    test.each(NOTICE_KINDS)('accepts the kind %s', async (kind) => {
      expect(await new Notice(noticeValues({ kind })).validate()).toBe(true)
    })

    test('refuses a kind it does not know', async () => {
      const notice = new Notice(noticeValues({ kind: 'weather' }))

      expect(await notice.validate()).toBe(false)
      expect(brokenRules(notice)).toEqual([{ field: 'kind', rule: 'in' }])
    })

    test.each(['kind', 'title', 'message', 'at'])('requires its %s', async (field) => {
      const notice = new Notice(noticeValues({ [field]: null }))

      expect(await notice.validate()).toBe(false)
      expect(brokenRules(notice)).toContainEqual({ field, rule: 'required' })
    })
  })

  describe('.Events', () => {
    test('NoticeCreated carries a notice once it is saved for the first time', async () => {
      const heard = heardCreated()

      const notice = await storedNotice()

      expect(heard.map(each => each.toObject())).toEqual([notice.toObject()])
    })

    test('NoticeCreated is not published when a notice is marked read or removed', async () => {
      const notice = await storedNotice()
      const heard = heardCreated()

      await notice.markRead()
      await notice.destroy()

      expect(heard).toEqual([])
    })
  })

  describe('.newestFirst', () => {
    test('gives every notice, the newest first', async () => {
      const older = await storedNotice({ at: '2026-12-07T18:30:00.000Z' })
      const newest = await storedNotice({ at: '2026-12-08T10:02:00.000Z' })
      const middle = await storedNotice({ at: '2026-12-08T09:32:00.000Z' })

      expect((await Notice.newestFirst()).map(({ id }) => id)).toEqual([newest.id, middle.id, older.id])
    })

    test('gives none when there are none', async () => {
      expect(await Notice.newestFirst()).toEqual([])
    })
  })

  describe('#markRead', () => {
    test('saves it read', async () => {
      const notice = await storedNotice()

      expect(await notice.markRead()).toBe(true)
      expect((await Notice.find(notice.id)).read).toBe(true)
    })
  })
})
