import { html } from 'lit-html'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { TimelineComponent } from '../../../lib/ui_framework/components/timeline_component.js'
import NoticeEntry from './notice_entry.js'

// No Playground: NoticeEntry is not a component, only the options it gives a TimelineItem.
export default { title: 'Notices/NoticeEntry', parameters: { layout: 'fullscreen' } }

/**
 * One notice of each kind, with the words the boards show. A view passes its own, translated.
 *
 * @typedef {object} Notice
 * @property {string} kind
 * @property {string} title
 * @property {string} word the kind, as the stories label it
 * @property {string} day the day it happened, as its group's heading says it
 * @property {string} time the time alone
 * @property {string} datetime when it happened, an ISO time
 * @property {string} sentence
 * @property {string} follow the follow-up button's label
 */

/** @type {Notice[]} */
const NOTICES = [
  {
    kind: 'failed',
    title: 'Couldn’t send “Quarterly letter, Q3”',
    word: 'Failed',
    day: 'Today',
    time: '10:48',
    datetime: '2026-12-10T10:48:00Z',
    sentence: 'The website refused access (403).',
    follow: 'Open the download'
  },
  {
    kind: 'onYourRemarkable',
    title: '“Attention is all you need” is on your reMarkable',
    word: 'On your reMarkable',
    day: 'Today',
    time: '10:41',
    datetime: '2026-12-10T10:41:00Z',
    sentence: 'It is in /YoLeo/Papers to read.',
    follow: 'Open in Documents'
  },
  {
    kind: 'downloadsWaiting',
    title: '2 downloads are waiting',
    word: 'Downloads waiting',
    day: 'Today',
    time: '10:30',
    datetime: '2026-12-10T10:30:00Z',
    sentence: 'They paused when the reMarkable cloud stopped answering.',
    follow: 'Resume both'
  },
  {
    kind: 'connection',
    title: 'The reMarkable cloud is not answering',
    word: 'Connection',
    day: 'Today',
    time: '10:22',
    datetime: '2026-12-10T10:22:00Z',
    sentence: 'YoLeo will try again on its own.',
    follow: 'Check the connection'
  },
  {
    kind: 'nearing50Days',
    title: '“Annual report 2024” is nearing 50 days',
    word: 'Nearing 50 days',
    day: 'Yesterday',
    time: '18:05',
    datetime: '2026-12-09T18:05:00Z',
    sentence: 'YoLeo stops tracing a document 50 days after its download.',
    follow: 'Open the document'
  },
  {
    kind: 'accessWithdrawn',
    title: 'YoLeo can no longer reach your reMarkable',
    word: 'Access withdrawn',
    day: 'Wednesday 2 December',
    time: '09:12',
    datetime: '2026-12-02T09:12:00Z',
    sentence: 'The access was withdrawn from your reMarkable account. Pair YoLeo again to keep downloading.',
    follow: 'Pair again'
  }
]

/**
 * More's menu, as Np02 shows it for a failed notice: the follow-up again, a divider, then Remove. "Mark as unread"
 * is out (decision 2).
 *
 * @param {Notice} notice
 * @returns {object[]} MenuGroup options
 */
const menuGroupsFor = notice => [
  { slots: { items: [{ slots: { default: notice.follow } }] } },
  { slots: { items: [{ variant: 'danger', slots: { default: 'Remove' } }] } }
]

/**
 * A notice's entry options, as a view asks for them. The stories have no view, so nothing runs on a press.
 *
 * @param {string} id
 * @param {Notice} notice
 * @param {object} [state] `unread`, `current`
 * @returns {object} TimelineItem options
 */
const entryOf = (id, notice, { unread = false, current = false } = {}) => NoticeEntry.forNotice(notice.kind).itemWith({
  id,
  datetime: notice.datetime,
  time: notice.time,
  title: notice.title,
  sentence: notice.sentence,
  unread: unread ? 'Unread' : '',
  current,
  follow: { label: notice.follow },
  actions: unread ? { markAsRead: { label: 'Mark as read' } } : {},
  menu: { label: 'More actions', groups: menuGroupsFor(notice) }
})

/**
 * Entries on a Timeline, grouped by their day as the view groups them, at a surface's width and never wider than
 * the canvas. Width classes are passed written out in full, so Tailwind generates them.
 *
 * @param {string} label the Timeline's name
 * @param {Array<{ notice: Notice, item: object }>} entries each notice with its TimelineItem options, newest first
 * @param {object} [options]
 * @param {string} [options.width] a `tw:w-[…]` class
 * @returns {import('lit-html').TemplateResult}
 */
const timeline = (label, entries, { width = 'tw:w-[440px]' } = {}) => {
  const days = entries.reduce((groups, { notice, item }) => {
    const last = groups.at(-1)
    if (last?.slots.heading === notice.day) {
      last.slots.items.push(item)
      return groups
    }
    return [...groups, { slots: { heading: notice.day, items: [item] } }]
  }, [])
  return html`
    <div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line">
      ${TimelineComponent.render({ aria: { label }, slots: { groups: days } })}
    </div>`
}

const [failed, sent, waiting, connection, nearing, withdrawn] = NOTICES

/**
 * @param {string} id
 * @param {Notice} notice
 * @param {object} [state] `unread`, `current`
 * @returns {{ notice: Notice, item: object }}
 */
const placed = (id, notice, state) => ({ notice, item: entryOf(id, notice, state) })

export const Overview = {
  render: () => showcase(section({
    title: 'NoticeEntry',
    description: 'One notice as an entry of the Notices timeline: the time above the title; the kind\'s icon on the ' +
      'rail, in the kind\'s tone, filled while unread; the sentence; the follow-up, its words in line with the ' +
      'title\'s; Mark as read while unread, then More. Not a component: it gives a TimelineItem its options.'
  }, appearances(appearance => timeline(`Notices, ${appearance}`, [
    placed(`overview-${appearance}-failed`, failed, { unread: true }),
    placed(`overview-${appearance}-sent`, sent, { unread: true }),
    placed(`overview-${appearance}-waiting`, waiting),
    placed(`overview-${appearance}-connection`, connection),
    placed(`overview-${appearance}-nearing`, nearing),
    placed(`overview-${appearance}-withdrawn`, withdrawn)
  ]))))
}

export const Kinds = {
  render: () => showcase(section({
    title: 'Kinds',
    description: 'One entry of each kind, with its tone, its own icon and its follow-up, unread then read.'
  }, appearances(appearance => column(...NOTICES.map(notice =>
    example(notice.word, timeline(`${notice.word}, ${appearance}`, [
      placed(`kinds-${appearance}-${notice.kind}-unread`, notice, { unread: true }),
      placed(`kinds-${appearance}-${notice.kind}-read`, notice)
    ])))))))
}

export const ReadAndUnread = {
  name: 'Read and unread',
  render: () => showcase(section({
    title: 'Read and unread',
    description: 'An unread notice fills its square, is bold, has a word for screen readers and Mark as read. A ' +
      'read one tints its square and shows only More: "Mark as unread" is out.'
  }, appearances(appearance => column(
    example('Unread', timeline(`Unread, ${appearance}`, [placed(`read-${appearance}-unread`, failed, { unread: true })])),
    example('Read', timeline(`Read, ${appearance}`, [placed(`read-${appearance}-read`, failed)]))))))
}

export const Current = {
  render: () => showcase(section({
    title: 'Current',
    description: 'The entry whose details are open has the sunk fill, and keeps its controls shown.'
  }, appearances(appearance => example('The first entry open', timeline(`Notices, ${appearance}`, [
    placed(`current-${appearance}-failed`, failed, { current: true }),
    placed(`current-${appearance}-nearing`, nearing),
    placed(`current-${appearance}-withdrawn`, withdrawn)
  ], { width: 'tw:w-[360px]' })))))
}

/** Np13's long notice: a long title and a sentence, which both wrap. */
const LONG = {
  ...failed,
  title: 'Couldn’t send “Proceedings of the 2026 Workshop on Reading, Annotating and Archiving Long Technical ' +
    'Documents on E-Ink Tablets, Volume 2”',
  sentence: 'The website asked for a sign-in, so YoLeo could not read the page. Open it in the browser, sign in, ' +
    'then download it again from the Downloads list.'
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'As on Np13: the title and the sentence wrap, under the time, beside the rail.'
  }, column(
    example('Unread · 440px', timeline('Long notice, unread', [placed('long-unread', LONG, { unread: true })])),
    example('Read · 300px', timeline('Long notice, read', [placed('long-read', LONG)], { width: 'tw:w-[300px]' })))))
}
