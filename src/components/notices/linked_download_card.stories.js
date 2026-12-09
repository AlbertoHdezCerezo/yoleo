import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import { SidePanelPinnedAreaController } from '../layout/side_panel_pinned_area_controller.js'
import { LinkedDownloadCardController } from './linked_download_card_controller.js'
import { NoticeDetailController } from './notice_detail_controller.js'

export default { title: 'Notices/LinkedDownloadCard', parameters: { layout: 'fullscreen' } }

const LETTER = {
  title: 'Quarterly letter, Q3',
  link: 'letters.example.org/2026/q3/quarterly-letter.pdf'
}

// A title and link too long for the card, as Nm13 shows them.
const LONG = {
  title: 'Proceedings of the annual meeting on reading, writing and the history of the printed page, volume II',
  link: 'proceedings.example.org/annual-meeting/2026/volume-2/reading-writing-and-the-printed-page.pdf'
}

const FAILED = { state: 'failed', word: 'Failed', facts: '2 attempts' }
const INTERRUPTED = { state: 'interrupted', word: 'Interrupted', facts: 'attempt 1' }
const ON_YOUR_REMARKABLE = { state: 'onYourRemarkable', word: 'On your reMarkable', facts: '/YoLeo' }

/**
 * LinkedDownloadCard options for a download in a state.
 *
 * @param {{ state: string, word: string, facts?: string }} state
 * @param {{ title: string, link: string }} [download]
 * @param {string} [format]
 * @returns {object} LinkedDownloadCard options
 */
const cardOptions = ({ state, word, facts }, { title, link } = LETTER, format = '') => ({
  values: { state, format },
  slots: { title, link, state: word, stateFacts: facts }
})

/**
 * As wide as a notice's details in the side panel inside its padding, never
 * wider than a narrow canvas. Width classes are written out in full, so
 * Tailwind generates them.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const narrow = (content) => html`<div class="tw:w-[336px] tw:max-w-[calc(100vw-6rem)]">${content}</div>`

/**
 * A failed download's notice details, around the card, as NoticeDetail draws them.
 *
 * @param {object} options LinkedDownloadCard options
 * @param {string} surface NoticeDetail's
 * @returns {import('lit-html').TemplateResult}
 */
const noticeDetail = (options, surface) => NoticeDetailController.render({
  surface,
  values: { kind: 'failed', linkedDownloadLabel: 'The download' },
  slots: {
    title: `Couldn’t send “${options.slots.title}”`,
    kind: 'Failed',
    time: 'Today, 10:48',
    message: 'The website refused access (403).',
    buttons: [
      { variant: 'primary', slots: { default: 'Open the download', leadingVisual: { values: { name: 'list' } } } },
      { slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } } },
      { variant: 'invisible', slots: { default: 'Remove', leadingVisual: { values: { name: 'trash' } } } }
    ],
    linkedDownload: options
  }
})

export const Overview = {
  render: () => showcase(section({
    title: 'LinkedDownloadCard',
    description: 'The card inside a notice\'s details that shows the download it is about: its thumbnail, title, link ' +
      'and state line. It only shows; the notice\'s buttons act.'
  }, appearances(() => examples(
    example('Failed · 2 attempts', narrow(LinkedDownloadCardController.render(cardOptions(FAILED)))),
    example('On your reMarkable · /YoLeo', narrow(LinkedDownloadCardController.render(cardOptions(ON_YOUR_REMARKABLE))))
  ))))
}

const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = cardOptions(FAILED)

export const Playground = playground(LinkedDownloadCardController, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => narrow(component)
})

export const States = {
  render: () => showcase(
    section({
      title: 'States',
      description: 'The state line takes its icon and tone from StateLabel; the word says what the colour shows.'
    }, appearances(() => examples(
      example('Failed · 2 attempts', narrow(LinkedDownloadCardController.render(cardOptions(FAILED)))),
      example('Interrupted · attempt 1', narrow(LinkedDownloadCardController.render(cardOptions(INTERRUPTED)))),
      example('On your reMarkable · /YoLeo', narrow(LinkedDownloadCardController.render(cardOptions(ON_YOUR_REMARKABLE))))
    ))),
    section({
      title: 'Format tile and facts',
      description: 'With a format, the thumbnail is the format tile instead of the sheet; without facts, the state\'s word stands alone.'
    }, appearances(() => examples(
      example('Format · EPUB', narrow(LinkedDownloadCardController.render(cardOptions(FAILED, LETTER, 'EPUB')))),
      example('No facts · Failed', narrow(LinkedDownloadCardController.render(cardOptions({ state: 'failed', word: 'Failed' }))))
    ))))
}

export const InANotice = {
  name: 'In a notice',
  render: () => showcase(section({
    title: 'In a notice',
    description: 'Under the "The download" eyebrow in a failed download\'s notice: in the Manager\'s detail pane on the ' +
      'page colour, where the card\'s surface sets it apart, and in the side panel\'s pinned area, on the same surface, ' +
      'where its line does.'
  }, column(
    example('Manager · the detail pane · 560px, as Nm01', html`
      <div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:bg-page tw:p-6">${noticeDetail(cardOptions(FAILED), 'manager')}</div>`),
    example('Manager · a long title and link, cut · as Nm13', html`
      <div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:bg-page tw:p-6">${noticeDetail(cardOptions(FAILED, LONG), 'manager')}</div>`),
    example('Side panel · the pinned area · 400px, as Ns01', html`
      <div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)]">
        ${SidePanelPinnedAreaController.render({
          slots: {
            eyebrow: 'Selected',
            close: { values: { label: 'Close the notice’s details' } },
            default: noticeDetail(cardOptions(FAILED), 'sidePanel')
          }
        })}
      </div>`)
  )))
}
