import { html } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, group, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { ListController } from './list_controller.js'
import { ProgressBarController } from './progress_bar_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/List', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const action = (label, name) => ({ values: { label }, slots: { icon: icon(name) } })
const line = (name, text, options = {}) => ({ ...options, slots: { ...(name && { icon: icon(name) }), default: text, ...options.slots } })

/** A row's ⋯ menu, its trigger described by the row's title like the trailing actions. */
const rowMenu = id => ({
  values: { align: 'end' },
  slots: {
    iconButton: { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: icon('more') }, aria: { describedby: `${id}-title` } },
    groups: [
      { slots: { items: [{ slots: { default: 'Open the link', leadingVisual: icon('external') } }, { slots: { default: 'Send again', leadingVisual: icon('retry') } }] } },
      { slots: { items: [{ variant: 'danger', slots: { default: 'Remove from the list…', leadingVisual: icon('trash') } }] } }
    ]
  }
})

/** A running download's progress, with its percentage, as on Dp01. */
const progress = value => html`
  <div class="tw:flex tw:items-center tw:gap-2.5">
    ${ProgressBarController.render({ size: 'small', values: { value, label: 'Sending' } })}
    ${TextController.render({ size: 'small', tone: 'muted', tabular: true, slots: { default: `${value}%` } })}
  </div>`

/** A document's cover: a picture of its first page, here a plain paper card. */
const cover = () => html`<div aria-hidden="true" class="tw:h-18 tw:w-14 tw:border tw:border-edge tw:bg-surface tw:shadow-hard-sm"></div>`

// The rows of each list, as the screens draw them. `prefix` keeps ids apart when a story shows a list twice.
const downloads = (prefix, { selectable = false, selected = [], current } = {}) => [
  {
    id: `${prefix}-attention`,
    title: 'Attention is all you need',
    prominent: true,
    descriptions: [line('link', 'arxiv.org/abs/1706.03762'), line('pulse', 'PDF · 2.1 MB · /YoLeo/Papers', { tone: 'ink', slots: { state: 'Sending' } })],
    extra: progress(64),
    actions: [action('Pause', 'pause'), action('Cancel', 'x')]
  },
  {
    id: `${prefix}-report`,
    title: 'Annual report 2025: board summary and outlook',
    descriptions: [
      line('link', 'example.com/investors/annual-report-2025'),
      line('no-access', 'PDF · 4.8 MB · /YoLeo', { tone: 'danger', slots: { state: 'Failed' } }),
      line(null, 'The site asked for a sign-in, so the page could not be read.', { wrap: true })
    ],
    actions: [action('Try again', 'retry')]
  },
  {
    id: `${prefix}-slides`,
    title: 'Slides from the talk on e-ink typography',
    descriptions: [line('link', 'talks.example.org/e-ink'), line('check', 'PDF · 12 pages · /YoLeo/Talks · 2 h ago', { tone: 'success', slots: { state: 'Downloaded' } })],
    actions: [action('Open in Documents', 'file')]
  }
].map(({ id, title, prominent = false, descriptions, extra, actions }) => ({
  id,
  prominent,
  selected: selected.includes(id),
  current: id === current,
  values: selectable ? { selectLabel: `Select ${title}` } : {},
  slots: { default: title, descriptions, extra, trailingActions: actions, trailingMenu: rowMenu(id) }
}))

const documents = prefix => [
  ['papers', 'Attention is all you need', '/YoLeo/Papers', 'PDF · 2.1 MB · 15 pages', '3 Dec'],
  ['novel', 'The left hand of darkness', '/YoLeo/Books', 'EPUB · 1.2 MB · 304 pages', '28 Nov']
].map(([key, title, folder, details, sent]) => ({
  id: `${prefix}-${key}`,
  slots: {
    default: title,
    thumbnail: cover(),
    descriptions: [line('folder', folder), line('file', details), line('check', sent, { tone: 'success', slots: { state: 'Sent' } })],
    trailingActions: [action('Rename', 'pencil'), action('Move', 'folder-move')],
    trailingMenu: rowMenu(`${prefix}-${key}`)
  }
}))

const notices = prefix => [
  { key: 'failed', unread: true, title: 'Annual report 2025 could not be downloaded', kind: 'Download failed · 10 min ago', what: 'The site asked for a sign-in.', fix: 'Open the download' },
  { key: 'sent', unread: false, title: 'Slides from the talk is on your reMarkable', kind: 'Downloaded · 2 h ago', what: 'In /YoLeo/Talks, 12 pages.', fix: 'Open in Documents' }
].map(({ key, unread, title, kind, what, fix }) => ({
  id: `${prefix}-${key}`,
  prominent: unread,
  values: { marker: unread ? 'Unread' : '' },
  slots: {
    default: title,
    descriptions: [line('bell', kind), line(null, what, { wrap: true })],
    extra: ButtonController.render({ size: 'small', slots: { default: fix } }),
    trailingActions: unread ? [action('Mark as read', 'check')] : [],
    trailingMenu: rowMenu(`${prefix}-${key}`)
  }
}))

const configurations = prefix => [
  ['arxiv', 'arxiv.org', '/YoLeo/Papers to read/2026/Spring semester', 'PDF only · No limit'],
  ['news', 'The Daily Example: long reads and weekend essays', '/YoLeo/News/Long reads', 'PDF and EPUB · Up to 50 MB']
].map(([key, site, folder, formats]) => ({
  id: `${prefix}-${key}`,
  values: { interactive: true, expandable: true, expanded: false },
  slots: {
    default: site,
    leadingVisual: icon('globe'),
    trailingVisual: icon('chevron-right'),
    descriptions: [line('folder', folder, { path: true }), line('file', formats)]
  }
}))

/** A list as a view places it: named, on the page colour, as wide as the popup at most. */
const list = (label, items, options = {}) => html`
  <div class="tw:max-w-[440px] tw:border-t tw:border-line">${ListController.render({ ...options, aria: { label }, slots: { items } })}</div>`

/** One list per story, in light and dark side by side. */
const story = ({ title, description }, content) => ({ render: () => showcase(section({ title, description }, appearances(content))) })

export const Overview = {
  render: () => showcase(section({
    title: 'List',
    description: 'A plain list of rows, each with its own controls: a running, a failed and a finished download, the ' +
      'last one open; the same rows in select mode, two of them ticked; and the rows that stand in while a list loads.'
  }, appearances(appearance => html`
    ${group('Downloads', list('Downloads', downloads(`overview-${appearance}`, { current: `overview-${appearance}-slides` })))}
    ${group('Select mode', list('Downloads', downloads(`overview-selecting-${appearance}`, {
      selectable: true,
      selected: [`overview-selecting-${appearance}-attention`, `overview-selecting-${appearance}-slides`]
    }), { selecting: true }))}
    ${group('Loading', list('Downloads', [], { values: { busy: true } }))}`)))
}

export const Playground = playground(ListController, {
  args: { aria: { label: 'Downloads' }, slots: { items: downloads('playground', { selectable: true }) } },
  frame: component => html`<div class="tw:w-[440px] tw:max-w-full tw:border-t tw:border-line">${component}</div>`
})

export const Downloads = story({
  title: 'Downloads',
  description: 'As on Dp01: the running row on white with its progress, the failed one with its reason, wrapped, and ' +
    'the finished one; state words in their tone, the actions on the title\'s line and the ⋯ menu.'
}, appearance => list('Downloads', downloads(`downloads-${appearance}`)))

export const Documents = story({
  title: 'Documents',
  description: 'As on Op01: each row with its cover, a little roomier, the folder, the details and when it was sent.'
}, appearance => list('Documents', documents(`documents-${appearance}`)))

export const Notices = story({
  title: 'Notices',
  description: 'As on Np01: an unread notice on white, its title bold after a small ink square (screen readers hear ' +
    '"Unread" first), with the one action that fixes it under its lines.'
}, appearance => list('Notices', notices(`notices-${appearance}`)))

export const Configurations = story({
  title: 'Configurations',
  description: 'As on Cp01: the whole row opens the configuration in place. The folder path is shortened in the ' +
    'middle, keeping its first and last folders; resize the canvas to see it shorten.'
}, appearance => list('Configurations', configurations(`configurations-${appearance}`)))

export const Selecting = story({
  title: 'Select mode',
  description: 'While the list is selecting, every row shows its checkbox, which a click anywhere on the row ticks, ' +
    'and drops its own buttons, the actions and the ⋯ menu, so nothing acts on one row alone. Two rows are ticked ' +
    'and sunk. Out of select mode no row shows a checkbox.'
}, appearance => list('Downloads', downloads(`selecting-${appearance}`, {
  selectable: true,
  selected: [`selecting-${appearance}-attention`, `selecting-${appearance}-slides`]
}), { selecting: true }))

export const CurrentRow = story({
  title: 'Current row',
  description: 'As on Dm01: in the side panel and the Manager, the open row is sunk with an ink bar at its left, and ' +
    'says so to screen readers with aria-current.'
}, appearance => list('Downloads', downloads(`current-${appearance}`, { current: `current-${appearance}-report` })))

export const Loading = story({
  title: 'Loading',
  description: 'As on Dp10: a busy list with no rows yet shows four still rows of skeleton lines, hidden from screen ' +
    'readers; the list is aria-busy and the view announces the wait once.'
}, () => list('Downloads', [], { values: { busy: true } }))

/** Waits until the plain download row's cut title is wrapped in its tooltip, then hovers it. */
const hoverCutTitle = async ({ canvasElement }) => {
  // the title's words, cut after two lines: the trigger of the tooltip the title wraps them in once cut
  const title = () => canvasElement.querySelector('#long-download-title-tooltip [data-yo-common--list-item-title-target="words"]')
  await waitFor(() => expect(title()).toBeTruthy())
  await userEvent.hover(title())
  const bubble = canvasElement.querySelector('#long-download-title-tooltip-bubble')
  await waitFor(() => expect(bubble.matches(':popover-open')).toBe(true))
  // right next to the two lines that show, above or below them, never past the lines the cut hides
  const words = title().getBoundingClientRect()
  const placed = bubble.getBoundingClientRect()
  await expect(Math.min(Math.abs(placed.top - words.bottom), Math.abs(words.top - placed.bottom))).toBeLessThanOrEqual(8)
}

export const LongTexts = {
  render: () => showcase(section({
    title: 'Long texts',
    description: 'As on Dp23, in a narrow list: titles stop after two lines and lines after one, with …; screen ' +
      'readers hear them in full, and so does the row once opened. A cut title shows in full in a tooltip on hover, ' +
      'and in a row that opens also on keyboard focus of its title; the download\'s shows open.'
  }, html`
    <div class="tw:max-w-[320px] tw:border-t tw:border-line">${ListController.render({
      aria: { label: 'Downloads' },
      slots: {
        items: [
          {
            id: 'long-configuration',
            values: { interactive: true },
            slots: {
              default: 'The Daily Example: long reads, weekend essays and the archive of every interview since 1998',
              leadingVisual: icon('globe'),
              trailingVisual: icon('chevron-right'),
              descriptions: [line('folder', '/YoLeo/News/Long reads/Weekend essays/2026', { path: true })]
            }
          },
          {
            id: 'long-download',
            slots: {
              default: 'A very long title for a report about the many ways a document can be sent to an e-ink tablet',
              descriptions: [line('link', 'example.com/reports/2026/the-many-ways-a-document-can-be-sent'), line('check', 'PDF · 4.8 MB · /YoLeo/Reports/2026 · 2 h ago', { tone: 'success', slots: { state: 'Downloaded' } })],
              trailingActions: [action('Open in Documents', 'file')],
              trailingMenu: rowMenu('long-download')
            }
          }
        ]
      }
    })}</div>`)),
  play: hoverCutTitle
}

export const RowMenu = {
  render: () => showcase(section({
    title: 'Row menu',
    description: 'As on Dp04: the ⋯ menu opens in the top layer, above the rows, so the list never clips it. The first ' +
      'row\'s menu shows open.'
  }, html`<div class="tw:pb-48">${list('Downloads', downloads('row-menu'))}</div>`)),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('[popovertarget]'))
    await waitFor(() => expect(canvasElement.querySelector('[role="menu"]').matches(':popover-open')).toBe(true))
  }
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab moves through each row\'s controls in reading order. In select mode the checkbox is each row\'s ' +
      'only stop, so Tab goes row to row and Space ticks. A row that opens draws its focus edge inside the row. The ' +
      'play function tabs into each list.'
  }, html`
    ${group('Downloads', list('Downloads', downloads('keyboard')))}
    ${group('Downloads · select mode', list('Downloads', downloads('keyboard-selecting', { selectable: true }), { selecting: true }))}
    ${group('Configurations', list('Configurations', configurations('keyboard')))}`)),
  play: async ({ canvasElement }) => {
    const [first, second] = canvasElement.querySelectorAll('[aria-label="Downloads"][data-selecting="true"] input[type="checkbox"]')
    first.focus()
    await userEvent.tab()
    await expect(document.activeElement).toBe(second)
    await userEvent.keyboard(' ')
    await expect(second.checked).toBe(true)
    const titleButton = canvasElement.querySelector('[aria-label="Configurations"] button[aria-expanded]')
    titleButton.focus()
    await userEvent.tab()
    await userEvent.tab({ shift: true })
    await expect(document.activeElement).toBe(titleButton)
  }
}

export const Dark = {
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every list on the dark theme: the same tokens, so rows, fills, bars and tones follow it.'
  }, html`
    <div data-appearance="dark" class="tw:flex tw:flex-col tw:gap-6 tw:bg-page tw:p-5 tw:text-ink">
      ${group('Downloads', list('Downloads', downloads('dark', { selectable: true, selected: ['dark-report'], current: 'dark-slides' })))}
      ${group('Documents', list('Documents', documents('dark')))}
      ${group('Notices', list('Notices', notices('dark')))}
      ${group('Configurations', list('Configurations', configurations('dark')))}
    </div>`))
}
