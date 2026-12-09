import { html, nothing } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ProgressBarController } from './progress_bar_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/ProgressBar', parameters: { layout: 'fullscreen' } }

// The words around the bar are the view's, as on the screens: the bar is
// named by the same words through its label.

// The example's figure sizes itself to its content, so the width is capped
// by the viewport, less the page's and the panel's padding, on a narrow pane.
/** @param {unknown} content @returns {import('lit-html').TemplateResult} a bar's width on the sheet, narrower on a narrow pane */
const sized = (content) => html`<div class="tw:flex tw:w-72 tw:max-w-[calc(100vw-6rem)] tw:flex-col tw:gap-1.5">${content}</div>`

const words = (text, options = {}) => TextController.render({ font: 'ui', size: 'small', ...options, slots: { default: text } })

/**
 * The label on the left and the value on the right, above the bar, as the sheet's "A download".
 *
 * @param {string} label
 * @param {string} value
 * @param {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} args the bar's
 */
const labelled = (label, value, args) => sized(html`
  <div class="tw:flex tw:items-baseline tw:justify-between tw:gap-3">
    ${words(label, { weight: 'medium' })}
    ${value ? words(value, { tone: 'muted', tabular: true }) : nothing}
  </div>
  ${ProgressBarController.render({ ...args, values: { label, ...args.values } })}`)

const sizes = () => examples(
  example('Small · 4px', sized(ProgressBarController.render({ size: 'small', values: { value: 64, label: 'Sending' } }))),
  example('Medium · 8px', sized(ProgressBarController.render({ values: { value: 64, label: 'Sending' } }))),
  example('Large · 12px', sized(ProgressBarController.render({ size: 'large', values: { value: 64, label: 'Sending' } }))),
  example('Outlined · 10px, medium only', sized(ProgressBarController.render({ outlined: true, values: { value: 64, label: 'Sending' } }))))

const sending = () => labelled('Sending to your reMarkable', '64% · 1.4 of 2.2 MB', { values: { value: 64, valueText: '1.4 of 2.2 MB' } })
const paused = () => labelled('Paused', '38%', { paused: true, values: { value: 38 } })
const waiting = () => labelled('Waiting for its turn to send', '', { indeterminate: true })

const download = () => examples(
  example('Running', sending()),
  example('Paused · muted, the value kept', paused()),
  example('Indeterminate · nothing to measure yet', waiting()))

/** A swatch in the segment's colour and the count in words beside it, so colour is never the only cue. */
const outcome = (count, tone, swatch) => html`
  <li class="tw:flex tw:items-center tw:gap-1.5">
    <span aria-hidden="true" class="tw:size-2 tw:shrink-0 ${swatch} tw:forced-colors:forced-color-adjust-none tw:forced-colors:bg-[CanvasText]"></span>
    ${words(count, { tone })}
  </li>`

// Class names are written out in full so Tailwind's content scanner generates each of them.
const batch = ({ paused: isPaused = false } = {}) => sized(html`
  <div class="tw:flex tw:items-baseline tw:justify-between tw:gap-3">
    ${words('Moving 12 documents', { weight: 'medium' })}
    ${words('9 of 12', { tone: 'muted', tabular: true })}
  </div>
  ${ProgressBarController.render({
    size: 'large',
    paused: isPaused,
    values: { value: 9, max: 12, label: 'Moving 12 documents', valueText: '8 moved, 1 failed, 3 to go' },
    slots: {
      segments: [
        { variant: 'success', values: { value: 8 } },
        { variant: 'danger', values: { value: 1 } }
      ]
    }
  })}
  <ul class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-x-4 tw:gap-y-1 tw:p-0">
    ${outcome('8 moved', 'success', 'tw:bg-success')}
    ${outcome('1 failed', 'danger', 'tw:bg-danger')}
    ${outcome('3 to go', 'muted', 'tw:bg-track')}
  </ul>`)

const batches = () => examples(
  example('Running · succeeded and failed side by side', batch()),
  example('Paused · every segment muted', batch({ paused: true })))

/** A running download's row (Dp02): the document, then what it is doing and how far, small. */
const downloadRow = (title, doing, percent) => html`
  <li class="tw:flex tw:flex-col tw:gap-1.5 tw:border-b tw:border-line tw:py-2.5 tw:last:border-b-0">
    ${words(title, { size: 'medium', weight: 'medium', truncate: 'oneLine' })}
    <div class="tw:flex tw:items-center tw:gap-3">
      ${ProgressBarController.render({ size: 'small', values: { value: percent, label: doing } })}
      <span class="tw:flex tw:shrink-0 tw:gap-1.5">${words(doing, { tone: 'muted' })}${words(`${percent}%`, { tabular: true })}</span>
    </div>
  </li>`

const downloadRows = () => sized(html`
  <ul class="tw:m-0 tw:list-none tw:border tw:border-line tw:bg-surface tw:px-3 tw:py-0">
    ${downloadRow('Attention is all you need.pdf', 'Sending', 64)}
    ${downloadRow('The tablet as a notebook.epub', 'Reading', 30)}
  </ul>`)

/** The selection panel while a batch runs (Dp14). */
const selectionPanel = () => sized(html`
  <div class="tw:flex tw:flex-col tw:gap-2 tw:border tw:border-line tw:bg-surface tw:p-3">
    <div class="tw:flex tw:items-baseline tw:justify-between tw:gap-3">
      ${words('Sending again 2 of 3…', { weight: 'medium' })}
      ${words('66%', { tabular: true })}
    </div>
    ${ProgressBarController.render({ size: 'small', values: { value: 66, label: 'Sending again 2 of 3…' } })}
  </div>`)

const fromTheScreens = () => examples(
  example('Running downloads · Dp02', downloadRows()),
  example('A batch in the selection panel · Dp14', selectionPanel()))

export const Overview = {
  render: () => showcase(
    section({
      title: 'ProgressBar',
      description: 'A flat ink bar on a gray track that shows how far a download or a batch has gone. ' +
        'Its label is the words the view shows beside it; a batch says its counts in words next to their colours.'
    }, appearances(() => html`
      ${group('Sizes', sizes())}
      ${group('A download', download())}
      ${group('A batch', batch())}`)))
}

export const Playground = playground(ProgressBarController, {
  args: { value: 64, label: 'Sending' },
  frame: bar => sized(bar)
})

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (4px) in rows and panels, on every screen so far. Medium (8px) is the default, and the only one ' +
      'that can be outlined: a 10px track with an ink edge. Large (12px) for a batch on its own.'
  }, appearances(sizes)))
}

export const ADownload = {
  render: () => showcase(section({
    title: 'A download',
    description: 'What is in progress on the left, how far on the right, and the bar below. Paused turns the bar muted and ' +
      'keeps the value; indeterminate slides a bar along the track while there is nothing to measure.'
  }, appearances(download)))
}

export const ABatch = {
  render: () => showcase(section({
    title: 'A batch',
    description: 'One segment per outcome, split by a 2px gap, with the counts in words below in their colours. ' +
      'Screen readers hear the same counts through the bar\'s value text.'
  }, appearances(batches)))
}

export const FromTheScreens = {
  render: () => showcase(section({
    title: 'From the screens',
    description: 'Always small and ink, with the percentage beside it: every running download row, and a batch in the selection panel.'
  }, appearances(fromTheScreens)))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every size, a download, a batch and the screens\' uses on a dark page. Colours are theme tokens, so the bar follows the appearance.'
  }, group('Sizes', sizes()), group('A download', download()), group('A batch', batches()), group('From the screens', fromTheScreens())))
}
