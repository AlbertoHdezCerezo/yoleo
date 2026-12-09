import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { EyebrowController } from './eyebrow_controller.js'
import { ListController } from './list_controller.js'
import { ListItemDescriptionController } from './list_item_description_controller.js'
import { ProgressBarController } from './progress_bar_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/ListItemDescription', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })

/** A line's options: an icon (or none, to keep the column empty), the text and whatever the example adds. */
const line = (name, text, options = {}) => ({ ...options, slots: { ...(name && { icon: icon(name) }), default: text, ...options.slots } })

/** Lines on their own, stacked as a ListItem stacks them: a flex column with a 6px gap. */
const lines = (...options) => html`
  <div class="tw:flex tw:flex-col tw:gap-1.5">${options.map(option => ListItemDescriptionController.render(option))}</div>`

/** A row with the lines under its title. */
const row = (id, descriptions) => ({ id, slots: { default: 'Quarterly letter, Q3', descriptions } })

/** Rows in a ListController, as they always sit, 440px wide at most. */
const rows = (label, items) => html`
  <div class="tw:w-[440px] tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line">${ListController.render({ aria: { label }, slots: { items } })}</div>`

/** The lines on their own, at a narrow details column's width. */
const onItsOwn = (descriptions) => html`<div class="tw:w-[280px] tw:max-w-[calc(100vw-6rem)]">${lines(...descriptions)}</div>`

/** The same lines in rows and on their own, side by side when there is room. */
const bothUses = (label, items, descriptions) => examples(
  example('In a row', rows(label, items)),
  example('On its own', onItsOwn(descriptions)))

const TONES = [
  line('clock', 'PDF · 4.8 MB · /YoLeo', { slots: { state: 'Waiting' } }),
  line('pulse', 'PDF · 4.8 MB · /YoLeo', { tone: 'ink', slots: { state: 'Sending' } }),
  line('check', 'PDF · 12 pages · 2 h ago', { tone: 'success', slots: { state: 'On your reMarkable' } }),
  line('hourglass', 'PDF · 4.8 MB · /YoLeo', { tone: 'attention', slots: { state: 'Paused' } }),
  line('no-access', 'PDF · 4.8 MB · /YoLeo', { tone: 'danger', slots: { state: 'Failed' } })
]

const LINK = line('link', 'letters.example.org/2026/q3/quarterly-letter.pdf')
const FAILED = line('no-access', 'PDF · /YoLeo · 10:48', { tone: 'danger', slots: { state: 'Failed' } })
/** A document's state with no facts after it, as its details draw it (Om01). */
const ON_YOUR_REMARKABLE = { tone: 'success', slots: { icon: icon('check'), state: 'On your reMarkable' } }
const REASON = line(null, 'The website refused access (403), so the page could not be read.', { wrap: true })
const FOLDER = line('folder', '/YoLeo/Letters/Quarterly letters/2026/Third quarter', { path: true })
/** A line of a row whose lines never have an icon, lined up with its title (a document found on the page). */
const NO_ICON_COLUMN = line(null, 'PDF · arxiv.org', { iconColumn: false })

export const Overview = {
  render: () => showcase(section({
    title: 'ListItemDescription',
    description: 'One line of secondary information: a 16px icon column, an optional state word in the line\'s tone, ' +
      'then the text, small and muted. It sits under a ListItem\'s title or on its own, in details, the current ' +
      'download and a finished batch, and looks the same in both. A row whose lines never have an icon turns the ' +
      'column off, so the text lines up with the title.'
  }, appearances(appearance => {
    const id = key => `overview-${appearance}-${key}`
    return html`
      ${group('Tones', bothUses('Tones', TONES.map((tone, index) => row(id(`tone-${index}`), [tone])), TONES))}
      ${group('State word', bothUses('State word', [row(id('state'), [FAILED])], [FAILED]))}
      ${group('State word alone', bothUses('State word alone', [row(id('word'), [ON_YOUR_REMARKABLE])], [ON_YOUR_REMARKABLE]))}
      ${group('Wrapped reason', bothUses('Wrapped reason', [row(id('reason'), [FAILED, REASON])], [FAILED, REASON]))}
      ${group('Shortened path', bothUses('Shortened path', [row(id('path'), [FOLDER])], [FOLDER]))}
      ${group('No icon column', bothUses('No icon column', [row(id('no-icon-column'), [NO_ICON_COLUMN])], [NO_ICON_COLUMN]))}`
  })))
}

export const Playground = playground(ListItemDescriptionController, {
  args: { slots: { icon: icon('folder'), default: '/YoLeo/Papers to read/2026/Spring semester' } },
  frame: component => html`<div class="tw:w-[240px] tw:max-w-[calc(100vw-6rem)]">${component}</div>`
})

/**
 * A surface at its width, never wider than a narrow canvas. Width classes are passed written out in full, so Tailwind
 * generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (width, content) => html`
  <div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-surface tw:p-6">
    <div class="tw:flex tw:flex-col tw:gap-3">${content}</div>
  </div>`

const title = words => TextController.render({ size: 'large', weight: 'semibold', slots: { default: words } })

export const OnItsOwn = {
  name: 'On its own',
  render: () => showcase(section({
    title: 'On its own',
    description: 'The lines a view draws outside any row, stacked with the 6px gap of a row: a download\'s details in ' +
      'the Manager, the current download in the side panel and a finished batch in the popup, each at its surface\'s ' +
      'width. Paths are shortened to the room they get.'
  }, column(
    example('Manager · a download\'s details · 640px, as Dm01', pane('tw:w-[640px]', html`
      ${title('Quarterly letter, Q3')}
      ${lines(FAILED, REASON, LINK, FOLDER)}`)),
    example('Side panel · the current download · 400px, as Ds01', pane('tw:w-[400px]', html`
      ${EyebrowController.render({ slots: { default: 'Now' } })}
      ${title('Annual report 2025')}
      ${lines(
        line('link', 'example-corp.com/investors/annual-report-2025.pdf'),
        line('pulse', '3.1 of 4.8 MB', { tone: 'ink', slots: { state: 'Sending' } }),
        line('folder', '/YoLeo/Reports/Annual reports/Example Corp/2025', { path: true }))}
      ${ProgressBarController.render({ size: 'small', values: { value: 64, label: 'Sending' } })}`)),
    example('Popup · a finished batch · 480px, as Dp15', pane('tw:w-[480px]', html`
      ${TextController.render({ font: 'ui', weight: 'semibold', slots: { default: 'Sent again: 2 of 3' } })}
      ${lines(
        line('check', 'Slides from the talk, Reading list for the seminar', { tone: 'success', slots: { state: '2 queued' } }),
        line('no-access', 'Quarterly letter, Q3: the website refused access (403)', { tone: 'danger', slots: { state: '1 couldn’t' } }))}`))
  )))
}
