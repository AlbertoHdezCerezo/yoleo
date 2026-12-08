import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import Button from './button_controller.js'
import DocumentThumbnail from './document_thumbnail_controller.js'
import FormControl from './form_control_controller.js'
import List from './list_controller.js'
import ListItem from './list_item_controller.js'
import ProgressBar from './progress_bar_controller.js'
import StateLabel from './state_label.js'
import Text from './text_controller.js'

export default { title: 'Common/ListItem', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const action = (label, name) => ({ values: { label }, slots: { icon: icon(name) } })
const line = (name, text, options = {}) => ({ ...options, slots: { ...(name && { icon: icon(name) }), default: text, ...options.slots } })
const LINES = [line('link', 'arxiv.org/abs/1706.03762'), line('file', 'PDF · 2.1 MB · /YoLeo/Papers')]
const GONE = StateLabel.forDocument('gone').descriptionWith({ word: 'Gone from your reMarkable', facts: 'Sent 21 Sep' })
const UNTRACEABLE = StateLabel.forDocument('untraceable').descriptionWith({ word: 'No longer traceable', facts: 'Sent 12 Aug' })

/** A row's ⋯ menu, its trigger described by the row's title like the trailing actions. */
const rowMenu = id => ({
  values: { align: 'end' },
  slots: {
    iconButton: { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: icon('more') }, aria: { describedby: `${id}-title` } },
    groups: [{ slots: { items: [{ slots: { default: 'Send again', leadingVisual: icon('retry') } }, { slots: { default: 'Open the link', leadingVisual: icon('external') } }] } }]
  }
})

/** A document's cover: a row's sheet, as Documents shows it before it has a picture of the first page. */
const cover = () => DocumentThumbnail.render({ size: 'small' })

/** A row with a title, the two usual lines and whatever the example adds. */
const row = (id, options = {}) => ({ id, ...options, slots: { default: 'Attention is all you need', descriptions: LINES, ...options.slots } })

/** Rows in a List, as they always sit, as wide as the popup at most. */
const rows = (label, items, options = {}) => html`
  <div class="tw:w-[440px] tw:max-w-full tw:border-t tw:border-line">${List.render({ ...options, aria: { label }, slots: { items } })}</div>`

/** One labelled example: a list of the rows. */
const shown = (label, items, options) => example(label, rows(label, items, options))

/** A story of headed, described sections of labelled examples. */
const story = (...sections) => ({ render: () => showcase(...sections) })

export const Overview = {
  render: () => showcase(section({
    title: 'ListItem',
    description: 'One row of a List: a leading icon or a cover, a title cut after two lines, lines of description on ' +
      'a 16px icon grid, room for a progress bar or an action, icon buttons and a ⋯ menu on the title\'s line, the ' +
      'row states, and a row in select mode, with its checkbox and without its own buttons.'
  }, appearances(appearance => {
    const id = key => `overview-${appearance}-${key}`
    return html`
      ${group('Slots', rows('Slots', [
        row(id('slots'), {
          prominent: true,
          slots: {
            leadingVisual: icon('file'),
            descriptions: [...LINES, line('pulse', '64% · 1.3 of 2.1 MB', { tone: 'ink', slots: { state: 'Sending' } })],
            extra: ProgressBar.render({ size: 'small', values: { value: 64, label: 'Sending' } }),
            trailingActions: [action('Pause', 'pause'), action('Cancel', 'x')],
            trailingMenu: rowMenu(id('slots'))
          }
        }),
        row(id('cover'), { slots: { thumbnail: cover(), trailingActions: [action('Rename', 'pencil')] } })
      ]))}
      ${group('States', rows('States', [
        row(id('current'), { current: true, slots: { default: 'Slides from the talk' } }),
        row(id('unread'), { prominent: true, values: { marker: 'Unread' }, slots: { default: 'Slides from the talk is on your reMarkable' } }),
        row(id('dimmed'), { dimmed: true, slots: { default: 'Lecture notes, week 3', descriptions: [GONE] } }),
        row(id('interactive'), {
          values: { interactive: true },
          slots: { default: 'arxiv.org', leadingVisual: icon('globe'), trailingVisual: icon('chevron-right'), descriptions: [line('folder', '/YoLeo/Papers to read/2026', { path: true })] }
        })
      ]))}
      ${group('Select mode', rows('Select mode', [
        row(id('selected'), { selected: true, values: { selectLabel: 'Select Attention is all you need' }, slots: { trailingActions: [action('Pause', 'pause')] } }),
        row(id('not-selected'), { values: { selectLabel: 'Select Slides from the talk' }, slots: { default: 'Slides from the talk' } })
      ], { selecting: true }))}`
  })))
}

export const Playground = playground(ListItem, {
  args: { id: 'playground', selectLabel: 'Select Attention is all you need', slots: { default: 'Attention is all you need', descriptions: LINES } },
  // A row only sits in a list; List's items take a row's options, not a rendered row, so the list is drawn here.
  frame: component => html`
    <ul aria-label="Playground" class="tw:m-0 tw:w-[440px] tw:max-w-full tw:list-none tw:border-t tw:border-line tw:p-0">${component}</ul>`
})

export const TitleAndDescriptions = story(
  section({
    title: 'Title',
    description: 'In Literata, 16px, cut with … after two lines; screen readers hear it in full.'
  }, column(
    shown('Short', [{ id: 'title-short', slots: { default: 'Attention is all you need' } }]),
    shown('Long, cut after two lines', [{ id: 'title-long', slots: { default: 'A very long title for a report about the many ways a document can be sent to an e-ink tablet, and back' } }]))),
  section({
    title: 'Descriptions',
    description: 'Each line has a 16px icon column, kept empty when it continues the line above. The tone colours the ' +
      'icon and the state word; the text stays muted, and the word says what the colour shows.'
  }, appearances(appearance => column(
    ...[
      ['muted', 'clock', 'Waiting', 'PDF · 4.8 MB · /YoLeo'],
      ['ink', 'pulse', 'Sending', 'PDF · 4.8 MB · /YoLeo'],
      ['success', 'check', 'Downloaded', 'PDF · 12 pages · 2 h ago'],
      ['attention', 'hourglass', 'Paused', 'PDF · 4.8 MB · /YoLeo'],
      ['danger', 'no-access', 'Failed', 'PDF · 4.8 MB · /YoLeo']
    ].map(([tone, name, state, text]) =>
      shown(`Tone · ${tone}`, [{ id: `tone-${appearance}-${tone}`, slots: { default: 'Annual report 2025', descriptions: [line(name, text, { tone, slots: { state } })] } }])),
    shown('No icon, wrapped · a failure reason', [{
      id: `wrap-${appearance}`,
      slots: {
        default: 'Annual report 2025',
        descriptions: [line('no-access', 'PDF · 4.8 MB · /YoLeo', { tone: 'danger', slots: { state: 'Failed' } }), line(null, 'The site asked for a sign-in, so the page could not be read.', { wrap: true })]
      }
    }]),
    shown('Cut at the end · a link', [{ id: `cut-${appearance}`, slots: { default: 'Annual report 2025', descriptions: [line('link', 'example.com/investors/reports/2025/annual-report-board-summary-and-outlook.pdf')] } }]),
    shown('Shortened in the middle · a folder path', [{ id: `path-${appearance}`, slots: { default: 'arxiv.org', descriptions: [line('folder', '/YoLeo/Papers to read/2026/Spring semester/Machine learning/Transformers', { path: true })] } }]))))
)

export const LeadingVisual = story(section({
  title: 'Leading visual',
  description: 'A muted icon before the title, as in Configurations and New download.'
}, column(shown('Icon · globe', [row('leading', { slots: { leadingVisual: icon('globe'), default: 'arxiv.org' } })]))))

export const Thumbnail = story(section({
  title: 'Thumbnail',
  description: 'A 56px column for a document\'s cover, instead of a leading icon; the row gets a little more room.'
}, column(shown('Cover', [row('thumbnail', { slots: { thumbnail: cover(), descriptions: [line('folder', '/YoLeo/Papers'), line('file', 'PDF · 2.1 MB · 15 pages')] } })]))))

export const TrailingActionsAndMenu = story(section({
  title: 'Trailing actions and menu',
  description: 'Small invisible icon buttons on the title\'s line, named by their tooltip and described by the title, ' +
    'then a thin line and the ⋯ menu, which draws its own trigger.'
}, column(
  shown('Actions', [row('actions', { slots: { trailingActions: [action('Pause', 'pause'), action('Cancel', 'x')] } })]),
  shown('Menu', [row('menu', { slots: { trailingMenu: rowMenu('menu') } })]),
  shown('Actions and menu', [row('both', { slots: { trailingActions: [action('Rename', 'pencil'), action('Move', 'folder-move')], trailingMenu: rowMenu('both') } })]))))

export const TrailingVisual = story(section({
  title: 'Trailing visual',
  description: 'A muted icon at the row\'s end: the chevron of a row that opens.'
}, column(shown('Chevron', [row('trailing', { values: { interactive: true }, slots: { default: 'arxiv.org', trailingVisual: icon('chevron-right') } })]))))

export const VisualAlignment = story(section({
  title: 'Visual alignment',
  description: 'The leading and trailing visuals sit on the title\'s first line, or in the middle of the row ' +
    '(`visualAlignment: \'center\'`), as the Configurations rows place their icon and chevron.'
}, column(
  shown('Title · default', [row('visual-title', { values: { interactive: true }, slots: { default: 'arxiv.org', leadingVisual: icon('globe'), trailingVisual: icon('chevron-right') } })]),
  shown('Center', [row('visual-center', { visualAlignment: 'center', values: { interactive: true }, slots: { default: 'arxiv.org', leadingVisual: icon('globe'), trailingVisual: icon('chevron-right') } })]))))

export const Extra = story(section({
  title: 'Extra',
  description: 'Under the lines, lined up with their text, and clickable even in a row that opens: a progress bar with ' +
    'its percentage, or the one action that fixes a notice.'
}, column(
  shown('Progress bar', [row('progress', {
    prominent: true,
    slots: {
      extra: html`
        <div class="tw:flex tw:items-center tw:gap-2.5">
          ${ProgressBar.render({ size: 'small', values: { value: 64, label: 'Sending' } })}
          ${Text.render({ size: 'small', tone: 'muted', tabular: true, slots: { default: '64%' } })}
        </div>`
    }
  })]),
  shown('Action', [row('extra-action', { slots: { default: 'Annual report 2025 could not be downloaded', descriptions: [line('bell', 'Download failed · 10 min ago')], extra: Button.render({ size: 'small', slots: { default: 'Open the download' } }) } })]))))

/** A state, shown on its own and next to a plain row, in light and dark. */
const stateSection = ({ title, description, label }, options) => section({ title, description }, appearances(appearance => column(
  shown(label, [row(`${title}-${appearance}`, options), row(`${title}-${appearance}-plain`, { slots: { default: 'A plain row under it' } })]))))

export const Prominent = story(stateSection({
  title: 'Prominent',
  description: 'On white: a running download, an unread notice. Other rows sit on the page colour.',
  label: 'Prominent, then plain'
}, { prominent: true }))

export const Marker = story(stateSection({
  title: 'Marker',
  description: 'An unread notice: a small ink square, a bold title, and its word read first by screen readers.',
  label: 'Unread, then plain'
}, { prominent: true, values: { marker: 'Unread' }, slots: { default: 'Slides from the talk is on your reMarkable' } }))

export const Selected = story(section({
  title: 'Selected',
  description: 'In select mode every row shows its checkbox, whose label covers the whole row, so a click anywhere on ' +
    'it ticks; a selected row is ticked and sunk. Its own buttons are gone, so nothing acts on one row alone. Out ' +
    'of select mode no row shows a checkbox.'
}, appearances(appearance => column(shown('Selected, then not selected', [
  row(`selected-${appearance}`, { selected: true, values: { selectLabel: 'Select Attention is all you need' } }),
  row(`selected-${appearance}-plain`, { values: { selectLabel: 'Select Slides from the talk' }, slots: { default: 'Slides from the talk' } })
], { selecting: true })))))

export const Current = story(stateSection({
  title: 'Current',
  description: 'The open row in the side panel and the Manager: sunk, with a 4px ink bar, and aria-current.',
  label: 'Current, then plain'
}, { current: true }))

/** A document gone from the reMarkable or no longer traceable, as Documents lists it: its cover, Send again and More. */
const goneDocument = (id, options = {}, state = GONE) => row(id, {
  ...options,
  dimmed: true,
  slots: {
    default: 'Lecture notes, week 3',
    thumbnail: cover(),
    descriptions: [line('file', 'PDF · 2.8 MB · 30 pages'), state],
    trailingActions: [action('Send again', 'retry')],
    trailingMenu: rowMenu(id)
  }
})

export const Dimmed = story(section({
  title: 'Dimmed',
  description: 'A document gone from the reMarkable or no longer traceable: its title and inline actions at 70%, its ' +
    'descriptions, cover and checkbox as they are, and its state word saying what the dimming shows. It combines with ' +
    'current and selected.'
}, appearances(appearance => column(
  shown('Gone, then plain', [goneDocument(`dimmed-${appearance}`), row(`dimmed-${appearance}-plain`, { slots: { default: 'A plain row under it', thumbnail: cover() } })]),
  shown('No longer traceable', [goneDocument(`dimmed-${appearance}-untraceable`, {}, UNTRACEABLE)]),
  shown('Dimmed and current', [goneDocument(`dimmed-${appearance}-current`, { current: true })]),
  shown('Dimmed and selected, in a list that is selecting', [
    goneDocument(`dimmed-${appearance}-selected`, { selected: true, values: { selectLabel: 'Select Lecture notes, week 3' } })
  ], { selecting: true })))))

/**
 * A small stand-in for what an open row holds: the download form in New download, the configuration editor in
 * Configurations.
 */
const standInForm = () => html`
  <div class="tw:flex tw:flex-col tw:gap-7">
    ${FormControl.render({
      layout: 'horizontal',
      labelWidth: 'narrow',
      slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: 'Attention Is All You Need' } } }
    })}
    ${Button.render({ variant: 'primary', block: true, slots: { default: 'Download to reMarkable', leadingVisual: icon('download') } })}
  </div>`

/** A document row of New download, closed or open in place. */
const documentRow = (id, expanded) => ({
  id,
  prominent: expanded,
  current: expanded,
  values: { interactive: true, expandable: true, expanded },
  slots: {
    default: expanded ? 'Attention Is All You Need' : 'Supplementary material',
    leadingVisual: icon('file'),
    trailingVisual: icon(expanded ? 'chevron-down' : 'chevron-right'),
    descriptions: expanded ? [] : [line(null, 'PDF · arxiv.org')],
    panel: standInForm()
  }
})

export const InteractiveAndExpandable = story(section({
  title: 'Interactive and expandable',
  description: 'The row opens something as a whole: its title is a button stretched over the row, with a focus edge ' +
    'inside it. Expandable rows open in place and say whether they are expanded.'
}, column(
  shown('Interactive', [row('interactive', { values: { interactive: true }, slots: { default: 'Open the download', trailingVisual: icon('chevron-right') } })]),
  shown('Expandable, closed', [row('expandable', {
    values: { interactive: true, expandable: true },
    slots: { default: 'arxiv.org', leadingVisual: icon('globe'), trailingVisual: icon('chevron-right'), descriptions: [line('folder', '/YoLeo/Papers to read/2026', { path: true }), line('file', 'PDF only · No limit')] }
  })]),
  shown('Expandable, open · aria-expanded="true"', [row('expanded', {
    values: { interactive: true, expandable: true, expanded: true },
    slots: { default: 'example.org', leadingVisual: icon('globe'), trailingVisual: icon('chevron-down'), descriptions: [line('folder', '/YoLeo/News', { path: true })] }
  })]))),
section({
  title: 'Opens in place',
  description: 'An open row shows its panel under the whole row, from the row\'s left edge, and its title button ' +
    'points at it with aria-controls; a closed row keeps its panel out of the page.'
}, appearances(appearance => column(
  shown('Open, holding a form, then closed', [documentRow(`in-place-${appearance}-open`, true), documentRow(`in-place-${appearance}-closed`, false)])))))

export const Dark = {
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every state on the dark theme: the same tokens, so fills, bars and tones follow it.'
  }, html`
    <div data-appearance="dark" class="tw:flex tw:flex-col tw:gap-4 tw:bg-page tw:p-5 tw:text-ink">
      ${rows('Dark', [
        row('dark-prominent', { prominent: true, slots: { trailingActions: [action('Pause', 'pause')], trailingMenu: rowMenu('dark-prominent') } }),
        row('dark-selected', { selected: true, values: { selectLabel: 'Select Attention is all you need' } }),
        row('dark-current', { current: true }),
        row('dark-unread', { values: { marker: 'Unread' }, slots: { default: 'Slides from the talk is on your reMarkable' } }),
        row('dark-dimmed', { dimmed: true, slots: { default: 'Lecture notes, week 3', descriptions: [GONE] } }),
        row('dark-failed', { slots: { descriptions: [line('no-access', 'PDF · 4.8 MB · /YoLeo', { tone: 'danger', slots: { state: 'Failed' } })] } })
      ])}
    </div>`))
}
