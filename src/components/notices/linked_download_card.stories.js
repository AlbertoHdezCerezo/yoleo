import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import Button from '../common/button_controller.js'
import Eyebrow from '../common/eyebrow_controller.js'
import ListItemDescription from '../common/list_item_description_controller.js'
import StateLabel from '../common/state_label.js'
import Text from '../common/text_controller.js'
import SidePanelPinnedArea from '../layout/side_panel_pinned_area_controller.js'
import LinkedDownloadCard from './linked_download_card_controller.js'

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
 * The eyebrow "The download" and the card under it, 12px apart, as
 * NoticeDetails places them.
 *
 * @param {object} options LinkedDownloadCard options
 * @returns {import('lit-html').TemplateResult}
 */
const theDownload = (options) => html`
  <div class="tw:flex tw:flex-col tw:gap-3">
    ${Eyebrow.render({ tag: 'p', slots: { default: 'The download' } })}
    ${LinkedDownloadCard.render(options)}
  </div>`

/**
 * A failed download's notice details, around the card. NoticeDetails has no
 * ticket yet: plain markup and the real components stand in for it.
 *
 * @param {object} options LinkedDownloadCard options
 * @returns {import('lit-html').TemplateResult}
 */
const noticeDetails = (options) => html`
  <div class="tw:flex tw:flex-col tw:gap-5">
    <div class="tw:flex tw:flex-col tw:gap-2">
      ${Text.render({ tag: 'p', size: 'large', weight: 'semibold', slots: { default: `Couldn’t send “${options.slots.title}”` } })}
      ${ListItemDescription.render(StateLabel.forNotice('failed').descriptionWith({ word: 'Failure', facts: 'Today, 10:48' }))}
    </div>
    ${Text.render({ tag: 'p', slots: { default: 'The website refused access (403).' } })}
    <div class="tw:flex tw:flex-wrap tw:gap-2">
      ${Button.render({ size: 'small', variant: 'primary', slots: { default: 'Open the download', leadingVisual: { values: { name: 'arrow-right' } } } })}
      ${Button.render({ size: 'small', slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } } })}
      ${Button.render({ size: 'small', variant: 'invisible', slots: { default: 'Remove', leadingVisual: { values: { name: 'trash' } } } })}
    </div>
    ${theDownload(options)}
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'LinkedDownloadCard',
    description: 'The card inside a notice\'s details that shows the download it is about: its thumbnail, title, link ' +
      'and state line. It only shows; the notice\'s buttons act.'
  }, appearances(() => examples(
    example('Failed · 2 attempts', narrow(LinkedDownloadCard.render(cardOptions(FAILED)))),
    example('On your reMarkable · /YoLeo', narrow(LinkedDownloadCard.render(cardOptions(ON_YOUR_REMARKABLE))))
  ))))
}

const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = cardOptions(FAILED)

export const Playground = playground(LinkedDownloadCard, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => narrow(component)
})

export const States = {
  render: () => showcase(
    section({
      title: 'States',
      description: 'The state line takes its icon and tone from StateLabel; the word says what the colour shows.'
    }, appearances(() => examples(
      example('Failed · 2 attempts', narrow(LinkedDownloadCard.render(cardOptions(FAILED)))),
      example('Interrupted · attempt 1', narrow(LinkedDownloadCard.render(cardOptions(INTERRUPTED)))),
      example('On your reMarkable · /YoLeo', narrow(LinkedDownloadCard.render(cardOptions(ON_YOUR_REMARKABLE))))
    ))),
    section({
      title: 'Format tile and facts',
      description: 'With a format, the thumbnail is the format tile instead of the sheet; without facts, the state\'s word stands alone.'
    }, appearances(() => examples(
      example('Format · EPUB', narrow(LinkedDownloadCard.render(cardOptions(FAILED, LETTER, 'EPUB')))),
      example('No facts · Failed', narrow(LinkedDownloadCard.render(cardOptions({ state: 'failed', word: 'Failed' }))))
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
      <div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:bg-page tw:p-6">${noticeDetails(cardOptions(FAILED))}</div>`),
    example('Manager · a long title and link, cut · as Nm13', html`
      <div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:bg-page tw:p-6">${theDownload(cardOptions(FAILED, LONG))}</div>`),
    example('Side panel · the pinned area · 400px, as Ns01', html`
      <div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)]">
        ${SidePanelPinnedArea.render({
          slots: {
            eyebrow: 'Selected',
            close: { values: { label: 'Close the notice’s details' } },
            default: noticeDetails(cardOptions(FAILED))
          }
        })}
      </div>`)
  )))
}
