import { Notice } from '../../../src/app/models/notice.js'
import { FollowUpAction, NoticeFollowUp } from '../../../src/app/models/notice_follow_up.js'

const noticeOf = kind => new Notice({ kind, title: 'A notice', message: 'What happened.', at: '2026-12-08T09:32:00.000Z' })

describe('NoticeFollowUp', () => {
  describe('.forNotice', () => {
    test('gives the follow-up of a Notice, and of its toObject()', () => {
      const notice = noticeOf('failed')

      expect(NoticeFollowUp.forNotice(notice)).toBeInstanceOf(NoticeFollowUp)
      expect(NoticeFollowUp.forNotice(notice.toObject()).action).toBe(NoticeFollowUp.forNotice(notice).action)
    })
  })

  describe('#action', () => {
    test.each([
      ['onYourRemarkable', FollowUpAction.OPEN_DOCUMENT],
      ['failed', FollowUpAction.OPEN_DOWNLOAD],
      ['downloadsWaiting', FollowUpAction.RESUME],
      ['connection', FollowUpAction.CHECK_CONNECTION],
      ['nearing50Days', FollowUpAction.OPEN_DOCUMENT],
      ['accessWithdrawn', FollowUpAction.PAIR_AGAIN]
    ])('a %s notice\'s is %s', (kind, action) => {
      expect(NoticeFollowUp.forNotice(noticeOf(kind)).action).toBe(action)
    })
  })

  describe('#section', () => {
    test.each([
      ['onYourRemarkable', 'documents'],
      ['failed', 'downloads'],
      ['nearing50Days', 'documents'],
      ['accessWithdrawn', 'pairing'],
      ['downloadsWaiting', null],
      ['connection', null]
    ])('a %s notice\'s opens %s', (kind, section) => {
      expect(NoticeFollowUp.forNotice(noticeOf(kind)).section).toBe(section)
    })
  })
})
