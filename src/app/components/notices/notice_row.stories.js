import { html } from 'lit-html'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ListCountBarComponent } from '../../../lib/ui_framework/components/list_count_bar_component.js'
import NoticeRow from './notice_row.js'

// No Playground: NoticeRow is not a component, only the options it gives a ListItem.
export default { title: 'Notices/NoticeRow', parameters: { layout: 'fullscreen' } }

/**
 * One notice of each kind, with the words the boards show. A view passes its own, translated.
 *
 * @typedef {object} Notice
 * @property {string} kind
 * @property {string} title
 * @property {string} word
 * @property {string} time
 * @property {string} sentence
 * @property {string} follow the follow-up button's label
 */

/** @type {Notice[]} */
const NOTICES = [
  {
    kind: 'failed',
    title: 'Couldn’t send “Quarterly letter, Q3”',
    word: 'Failed',
    time: 'Today, 10:48',
    sentence: 'The website refused access (403).',
    follow: 'Open the download'
  },
  {
    kind: 'onYourRemarkable',
    title: '“Attention is all you need” is on your reMarkable',
    word: 'On your reMarkable',
    time: 'Today, 10:41',
    sentence: 'It is in /YoLeo/Papers to read.',
    follow: 'Open in Documents'
  },
  {
    kind: 'downloadsWaiting',
    title: '2 downloads are waiting',
    word: 'Downloads waiting',
    time: 'Today, 10:30',
    sentence: 'They paused when the reMarkable cloud stopped answering.',
    follow: 'Resume both'
  },
  {
    kind: 'connection',
    title: 'The reMarkable cloud is not answering',
    word: 'Connection',
    time: 'Today, 10:22',
    sentence: 'YoLeo will try again on its own.',
    follow: 'Check the connection'
  },
  {
    kind: 'nearing50Days',
    title: '“Annual report 2024” is nearing 50 days',
    word: 'Nearing 50 days',
    time: 'Yesterday, 18:05',
    sentence: 'YoLeo stops tracing a document 50 days after its download.',
    follow: 'Open the document'
  },
  {
    kind: 'accessWithdrawn',
    title: 'YoLeo can no longer reach your reMarkable',
    word: 'Access withdrawn',
    time: '2 Dec, 09:12',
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
 * A notice's row options, as a view asks for them. The stories have no view, so nothing runs on a press.
 *
 * @param {string} id
 * @param {Notice} notice
 * @param {object} [state] `unread`, `current`
 * @returns {object} ListItem options
 */
const rowOf = (id, notice, { unread = false, current = false } = {}) => NoticeRow.forNotice(notice.kind).itemWith({
  id,
  title: notice.title,
  word: notice.word,
  time: notice.time,
  sentence: notice.sentence,
  unread: unread ? 'Unread' : '',
  current,
  follow: { label: notice.follow },
  actions: unread ? { markAsRead: { label: 'Mark as read' } } : {},
  menu: { label: 'More actions', groups: menuGroupsFor(notice) }
})

/**
 * Rows in a List, as the view will place them, at a surface's width and never wider than the canvas: under the
 * list's count bar, which shows the count alone, since notices are never selected for a batch. Width classes are
 * passed written out in full, so Tailwind generates them.
 *
 * @param {string} label the List's name
 * @param {object[]} items ListItem options
 * @param {object} [options]
 * @param {string} [options.width] a `tw:w-[…]` class
 * @param {number} [options.total] how many notices there are before a search; the rows shown by default
 * @returns {import('lit-html').TemplateResult}
 */
const list = (label, items, { width = 'tw:w-[440px]', total = items.length } = {}) => {
  const notices = total === 1 ? 'notice' : 'notices'
  const countLabel = items.length === total ? `${total} ${notices}` : `${items.length} of ${total} ${notices}`
  return html`
    <div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line">
      ${ListCountBarComponent.render({ values: { countLabel } })}
      ${ListComponent.render({ aria: { label }, slots: { items } })}
    </div>`
}

const [failed, sent, waiting, connection, nearing, withdrawn] = NOTICES

export const Overview = {
  render: () => showcase(section({
    title: 'NoticeRow',
    description: 'One notice as a row of the Notices list, as on Np01: unread notices first, bold on white with a ' +
      'small ink square; the kind and time in the kind\'s tone; the sentence; one follow-up button; Mark as read ' +
      'while unread, then More, under the list\'s count bar, which shows the count alone: notices are never ' +
      'selected for a batch. Not a component: it gives a ListItem its options.'
  }, appearances(appearance => list(`Notices, ${appearance}`, [
    rowOf(`overview-${appearance}-failed`, failed, { unread: true }),
    rowOf(`overview-${appearance}-sent`, sent, { unread: true }),
    rowOf(`overview-${appearance}-waiting`, waiting),
    rowOf(`overview-${appearance}-connection`, connection)
  ]))))
}

export const WithASearch = {
  name: 'With a search',
  render: () => showcase(section({
    title: 'With a search',
    description: 'While a search or a filter is on, the count bar says how many notices it leaves out of all of ' +
      'them, worded by the view. There is no Select: the header keeps Mark all as read and More.'
  }, appearances(appearance => list(`Notices, ${appearance}`, [
    rowOf(`search-${appearance}-failed`, failed, { unread: true })
  ], { total: 12 }))))
}

export const Kinds = {
  render: () => showcase(section({
    title: 'Kinds',
    description: 'One row of each kind, with its tone, its icon and its follow-up button. "Check the connection" and ' +
      '"Pair again" have no icon.'
  }, appearances(appearance => column(...NOTICES.map(notice =>
    example(notice.word, list(`${notice.word}, ${appearance}`, [rowOf(`kinds-${appearance}-${notice.kind}`, notice)])))))))
}

export const ReadAndUnread = {
  name: 'Read and unread',
  render: () => showcase(section({
    title: 'Read and unread',
    description: 'An unread notice is bold on white, with the ink square, a word for screen readers and Mark as ' +
      'read. A read one shows only More: "Mark as unread" is out.'
  }, appearances(appearance => column(
    example('Unread', list(`Unread, ${appearance}`, [rowOf(`read-${appearance}-unread`, failed, { unread: true })])),
    example('Read', list(`Read, ${appearance}`, [rowOf(`read-${appearance}-read`, failed)]))))))
}

export const Current = {
  render: () => showcase(section({
    title: 'Current',
    description: 'As on Ns01: the row whose details are open has the sunk fill and the ink bar.'
  }, appearances(appearance => example('The first row open', list(`Notices, ${appearance}`, [
    rowOf(`current-${appearance}-failed`, failed, { current: true }),
    rowOf(`current-${appearance}-nearing`, nearing),
    rowOf(`current-${appearance}-withdrawn`, withdrawn)
  ], { width: 'tw:w-[360px]' })))))
}

/** Np13's long notice: a title cut after two lines, with its tooltip, and a sentence that wraps. */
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
    description: 'As on Np13: the title cuts after two lines and shows in full in a tooltip on hover; the sentence ' +
      'wraps.'
  }, column(
    example('Unread · 440px', list('Long notice, unread', [rowOf('long-unread', LONG, { unread: true })])),
    example('Read · 360px', list('Long notice, read', [rowOf('long-read', LONG)], { width: 'tw:w-[360px]' })))))
}
