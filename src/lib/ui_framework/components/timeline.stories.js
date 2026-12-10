import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../../.storybook/showcase.js'
import { ButtonComponent } from './button_component.js'
import { TimelineComponent } from './timeline_component.js'
import { TimelineItemComponent } from './timeline_item_component.js'

export default { title: 'Ui/Timeline', parameters: { layout: 'fullscreen' } }

const more = (id) => ({
  values: { align: 'end' },
  slots: {
    iconButton: { variant: 'invisible', size: 'small', aria: { describedby: `${id}-title` }, values: { label: 'More actions' }, slots: { icon: { values: { name: 'more' } } } },
    groups: [{ slots: { items: [{ variant: 'danger', slots: { default: 'Remove' } }] } }]
  }
})

// the follow-up as the Notices timeline draws it: an invisible small Button, its words in line with the title's
const followUp = (label) => ButtonComponent.render({ variant: 'invisible', size: 'small', classes: 'tw:-ml-2.5', slots: { default: label, trailingVisual: { values: { name: 'arrow-right' } } } })

/**
 * One TimelineItem's options, as the Notices timeline gives them.
 *
 * @param {object} entry
 * @returns {object}
 */
const entry = ({ id, tone, icon, time, datetime, title, description, unread = false, current = false, follow = null, actions = true }) => ({
  id,
  tone,
  unread,
  current,
  values: { datetime, unreadLabel: unread ? 'Unread' : '', interactive: true },
  slots: {
    time,
    icon: { values: { name: icon } },
    default: title,
    description,
    extra: follow ? followUp(follow) : null,
    trailingActions: actions && unread ? [{ values: { label: 'Mark as read' }, slots: { icon: { values: { name: 'check' } } } }] : [],
    trailingMenu: actions ? more(id) : null
  }
})

const TODAY = [
  entry({ id: 'e1', tone: 'danger', icon: 'x', time: '09:32', datetime: '2026-12-09T09:32', unread: true, title: 'Couldn’t send “Board minutes, October”', description: 'It is 64 MB, more than the 50 MB this website’s downloads may be.', follow: 'Open the download' }),
  entry({ id: 'e2', tone: 'success', icon: 'tablet', time: '09:02', datetime: '2026-12-09T09:02', unread: true, title: '“Recipes for the winter” is on your reMarkable', description: 'It is in /Cooking.', follow: 'Open in Documents' }),
  entry({ id: 'e3', tone: 'attention', icon: 'pause', time: '08:00', datetime: '2026-12-09T08:00', unread: true, title: '2 downloads are waiting', description: 'They stopped when the browser closed. Resume them to send them to your reMarkable.', follow: 'Resume' })
]
const MONDAY = [
  entry({ id: 'e4', tone: 'attention', icon: 'cloud-off', time: '18:30', datetime: '2026-11-30T18:30', unread: true, title: 'The reMarkable cloud couldn’t be reached', description: 'Downloads waited until the connection was back, 12 minutes later.', follow: 'Check the connection' }),
  entry({ id: 'e5', tone: 'attention', icon: 'hourglass', time: '09:00', datetime: '2026-11-30T09:00', title: '“Annual report 2024” is nearing 50 days', description: 'It has not been opened for 46 days. The reMarkable cloud may remove it after 50.', follow: 'Open the document' })
]
const SATURDAY = [
  entry({ id: 'e6', tone: 'danger', icon: 'no-access', time: '08:00', datetime: '2026-11-28T08:00', title: 'YoLeo can no longer reach your reMarkable', description: 'This browser was removed from your reMarkable account. Pair again to send downloads.', follow: 'Pair again' })
]

/**
 * A timeline as wide as the popup's section, never wider than a narrow canvas
 * or, from md, than half of it (a light or dark panel). Width classes are
 * written out in full, so Tailwind generates them.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (content) => html`<div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)] tw:bg-page">${content}</div>`

/**
 * @param {string} label the timeline's name
 * @param {object[]} groups TimelineGroup options
 * @param {object} [options] more Timeline options
 * @returns {import('lit-html').TemplateResult}
 */
const timeline = (label, groups, options = {}) => TimelineComponent.render({ aria: { label }, slots: { groups }, ...options })

/** Each appearance's ids differ, so the light and dark copies never share one. */
const withSuffix = (items, suffix) => items.map(item => ({ ...item, id: `${item.id}-${suffix}`, slots: { ...item.slots, trailingMenu: item.slots.trailingMenu && more(`${item.id}-${suffix}`) } }))

const notices = (suffix) => [
  { slots: { heading: 'Today', items: withSuffix(TODAY, suffix) } },
  { slots: { heading: 'Monday 30 November', items: withSuffix(MONDAY, suffix) } },
  { slots: { heading: 'Saturday 28 November', items: withSuffix(SATURDAY, suffix) } }
]

export const Overview = {
  render: () => showcase(section({
    title: 'Timeline',
    description: 'What happened, newest first, on a 1px rail grouped by day. Each entry has its time above its title, ' +
      'and its kind\'s icon on the rail in its tone: filled while unread, tinted once read. Mark as read and More show on ' +
      'hover, on focus and on the open entry.'
  }, appearances(appearance => box(timeline(`Notices · ${appearance}`, notices(appearance))))))
}

export const Playground = playground(TimelineItemComponent, {
  args: { tone: 'danger', unread: true, datetime: '2026-12-09T09:32', unreadLabel: 'Unread', interactive: true, slots: { ...TODAY[0].slots, trailingMenu: more('playground') } },
  frame: (_, { tone, unread, current, datetime, unreadLabel, interactive, slots }) => box(timeline('Playground', [{
    slots: { heading: 'Today', items: [{ id: 'playground', tone, unread, current, values: { datetime, unreadLabel, interactive }, slots }] }
  }]))
})

const STATES = [
  ['Unread · filled square, semibold title', entry({ id: 's1', tone: 'danger', icon: 'x', time: '09:32', datetime: '2026-12-09T09:32', unread: true, title: 'Couldn’t send “Board minutes, October”', description: 'It is 64 MB.' })],
  ['Read · tinted square, muted title', entry({ id: 's2', tone: 'danger', icon: 'x', time: '09:32', datetime: '2026-12-09T09:32', title: 'Couldn’t send “Board minutes, October”', description: 'It is 64 MB.' })],
  ['Current · the open entry, its actions shown', entry({ id: 's3', tone: 'success', icon: 'tablet', time: '09:02', datetime: '2026-12-09T09:02', current: true, unread: true, title: '“Recipes for the winter” is on your reMarkable', description: 'It is in /Cooking.' })],
  ['No description, no actions, not interactive', { ...entry({ id: 's4', tone: 'neutral', icon: 'bell', time: '07:15', datetime: '2026-12-09T07:15', title: 'YoLeo was updated', actions: false }), values: { datetime: '2026-12-09T07:15' } }]
]

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'Unread entries fill their square and set their title in ink, after a word only screen readers hear; read ' +
      'ones tint the square and mute the title. The open entry is sunk. An interactive entry\'s title is a button over the ' +
      'whole entry.'
  }, appearances(appearance => column(...STATES.map(([label, item]) =>
    example(label, box(timeline(`${label} · ${appearance}`, [{ slots: { heading: 'Today', items: withSuffix([item], appearance) } }]))))))))
}

const TONES = ['neutral', 'success', 'attention', 'danger']

const tones = (unread, appearance) => [{
  slots: {
    heading: 'Today',
    items: TONES.map((tone, index) => entry({
      id: `t-${tone}-${unread}-${appearance}`,
      tone,
      icon: ['bell', 'tablet', 'pause', 'x'][index],
      time: `0${9 - index}:00`,
      datetime: `2026-12-09T0${9 - index}:00`,
      unread,
      title: `A ${tone} entry`,
      actions: false
    }))
  }
}]

export const Tones = {
  render: () => showcase(section({
    title: 'Tones',
    description: 'The tone colours the square only; the words say what happened, so the tone never rests on colour alone.'
  }, appearances(appearance => examples(
    example('Unread', box(timeline(`Unread tones · ${appearance}`, tones(true, appearance)))),
    example('Read', box(timeline(`Read tones · ${appearance}`, tones(false, appearance))))))))
}

export const Busy = {
  render: () => showcase(section({
    title: 'Loading',
    description: 'While busy with nothing yet, four skeleton entries on the rail, hidden from screen readers: the timeline ' +
      'is aria-busy, and the view announces the wait once.'
  }, appearances(appearance => box(timeline(`Loading · ${appearance}`, [], { values: { busy: true } })))))
}

export const LongWords = {
  name: 'Long words',
  render: () => showcase(section({
    title: 'Long words',
    description: 'Titles and descriptions wrap, a long name without spaces included; the time keeps its own line, so the ' +
      'title has the whole width.'
  }, examples(example('A narrow column · 280px', html`<div class="tw:w-[280px] tw:max-w-[calc(100vw-6rem)] tw:bg-page">${timeline('Long words', [{
    slots: {
      heading: 'Today',
      items: [entry({ id: 'l1', tone: 'success', icon: 'tablet', time: '10:48', datetime: '2026-12-09T10:48', unread: true, title: '“Vaswani_Shazeer_Parmar_Uszkoreit_Jones_Attention_Is_All_You_Need_1706.03762v7.pdf” is on your reMarkable', description: 'It is in /Papers/Machine learning/Transformers/2017.', follow: 'Open in Documents' })]
    }
  }])}</div>`))))
}
