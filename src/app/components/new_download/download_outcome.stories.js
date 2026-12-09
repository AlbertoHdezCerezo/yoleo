import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { DownloadOutcomeComponent } from './download_outcome_component.js'

export default { title: 'NewDownload/DownloadOutcome', parameters: { layout: 'fullscreen' } }

const DETAILS = {
  slots: {
    items: [
      { slots: { term: 'Name', default: 'Attention Is All You Need' } },
      { slots: { term: 'Folder', default: '/YoLeo' } }
    ]
  }
}
const CLOSE_THE_WINDOW = 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.'
const KEEP_READING = 'You can keep reading: YoLeo carries on and tells you when it’s on your reMarkable.'
const SLOTS = { title: 'Download started', details: DETAILS, default: CLOSE_THE_WINDOW, follow: 'Follow it in YoLeo' }

const outcome = (options = {}) => DownloadOutcomeComponent.render({ ...options, slots: { ...SLOTS, ...options.slots } })

/**
 * Content at a surface's width, never wider than a narrow canvas. Width
 * classes are passed written out in full, so Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

// Plain markup stands in for the link field of DownloadForm (its ticket is not written yet), which the outcome sits under.
const linkField = (padding) => html`
  <div class="${padding} tw:pt-6 tw:pb-7">
    <p class="tw:m-0 tw:truncate tw:border tw:border-line tw:bg-surface tw:px-3 tw:py-2 tw:font-ui tw:text-sm tw:text-ink-muted">https://arxiv.org/pdf/1706.03762</p>
  </div>`

/**
 * A surface of the extension: its frame, the form's link field and the outcome under it, padded as the boards draw it.
 *
 * @param {{ width: string, padding: string }} surface written-out width and side padding classes
 * @returns {import('lit-html').TemplateResult}
 */
const panel = ({ width, padding }) => box(width, html`
  <div class="tw:border tw:border-line tw:bg-page">
    ${linkField(padding)}
    <div class="${padding} tw:pb-7">${outcome()}</div>
  </div>`)

// Mx06: the Manager's New download pane, the outcome under the pane's eyebrow.
const managerPane = () => box('tw:w-[600px]', html`
  <div class="tw:flex tw:flex-col tw:gap-7 tw:border tw:border-line tw:bg-page tw:px-10 tw:pt-6 tw:pb-8">
    ${EyebrowComponent.render({ slots: { default: 'Paste a link' } })}
    ${outcome()}
  </div>`)

// Wx14: plain markup stands in for the link widget's card (its ticket is not written yet), with the compact outcome inside.
const widgetCard = () => box('tw:w-[360px]', html`
  <div class="tw:border tw:border-edge tw:bg-surface tw:font-ui tw:text-ink tw:shadow-hard">
    <div class="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-line tw:px-4 tw:py-2.5">
      <span class="tw:font-content tw:text-[13px] tw:font-semibold">YoLeo</span>
      <span class="tw:text-[11px] tw:text-ink-muted">Send to reMarkable</span>
    </div>
    <div class="tw:p-4">${outcome({ spacing: 'compact', slots: { default: KEEP_READING } })}</div>
  </div>`)

const overview = () => html`
  ${group('Roomy', examples(example('The extension\'s panels · 28px between parts', box('tw:w-[416px]', outcome()))))}
  ${group('Compact', examples(example('The widget\'s card · 16px between parts', box('tw:w-[328px]',
    outcome({ spacing: 'compact', slots: { default: KEEP_READING } })))))}`

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadOutcome',
    description: 'What New download and the widget show once a download has started, in place of the form: a badge and title, ' +
      'the document\'s name and folder, a sentence saying the user can move on, and a button to follow it in YoLeo. ' +
      'It is a status region, so screen readers hear it without focus moving.'
  }, appearances(overview)))
}

export const Playground = playground(DownloadOutcomeComponent, {
  args: { slots: SLOTS },
  frame: (component) => box('tw:w-[416px]', component)
})

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'Where it shows: under the link in the popup (Fn06) and the side panel, in the Manager\'s New download pane (Mx06), ' +
      'and compact in the link widget\'s card (Wx14), which says "keep reading" instead of "close this window".'
  }, column(
    example('Popup · 480px', panel({ width: 'tw:w-[480px]', padding: 'tw:px-8' })),
    example('Side panel · 400px', panel({ width: 'tw:w-[400px]', padding: 'tw:px-6' })),
    example('Manager pane · up to 600px', managerPane()),
    example('Widget card · 360px, compact', widgetCard()))))
}
