import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { SectionHeaderComponent } from '../layout/section_header_component.js'
import { SidePanelPinnedAreaComponent } from '../layout/side_panel_pinned_area_component.js'
import { CurrentDownloadCardComponent } from './current_download_card_component.js'

export default { title: 'Downloads/CurrentDownloadCard', parameters: { layout: 'fullscreen' } }

// The side panel's width, never wider than a narrow canvas, nor than a panel of appearances(), which sit side by side
// from md up. An example's width can't follow its parent's: examples shrink to their content.
const WIDTH = 'tw:w-[400px] tw:max-w-[calc(100vw-6rem)]'
const PANEL_WIDTH = `${WIDTH} tw:md:max-w-[calc(50vw-5rem)]`

// The downloads of boards Ds01 and Ds16, with one set of numbers each: Ds16 draws the card at 3.1 of 4.8 MB and 64%,
// and the same download's row at 3.4 MB and 58%; here both say 2.0 of 3.4 MB and 58%.
const DOWNLOADS = {
  sending: {
    state: 'sending',
    word: 'Sending',
    title: 'Annual report 2025',
    link: 'example-corp.com/investors/annual-report-2025.pdf',
    format: 'PDF',
    done: '3.1',
    size: '4.8 MB',
    percent: 64
  },
  reading: {
    state: 'reading',
    word: 'Reading',
    title: 'Attention Is All You Need',
    link: 'arxiv.org/pdf/1706.03762',
    format: 'PDF',
    done: '0.7',
    size: '2.2 MB',
    percent: 30
  },
  paused: {
    state: 'paused',
    word: 'Paused',
    title: 'Field notes on reading',
    link: 'notes.example.org/field-notes-on-reading.pdf',
    format: 'EPUB',
    done: '1.1',
    size: '2.7 MB',
    percent: 41
  },
  interrupted: {
    state: 'interrupted',
    word: 'Interrupted',
    title: 'Lecture notes, week 12',
    link: 'course.example.edu/notes/week-12.pdf',
    format: '',
    done: '2.0',
    size: '3.4 MB',
    percent: 58
  }
}

/** A long title and a long link, from board Ds16's list. */
const LONG = {
  state: 'paused',
  word: 'Paused',
  title: 'Deep Residual Learning for Image Recognition: A Comprehensive Survey',
  link: 'proceedings.neurips.cc/paper_files/paper/2026/file/3f5ee243547dee91fbd053c1c4a845aa-Paper.pdf',
  format: 'PDF',
  done: '7.5',
  size: '18.4 MB',
  percent: 41
}

/**
 * The card's options for one download, in the words the Downloads view would pass.
 *
 * @param {object} download one of DOWNLOADS
 * @returns {object} CurrentDownloadCard options
 */
const cardOptions = ({ state, word, title, link, format, done, size, percent }) => ({
  values: { state, format, progressText: `${percent}%` },
  slots: {
    title,
    link,
    state: word,
    stateFacts: `${done} of ${size}`,
    progress: { values: { value: percent, label: title } }
  }
})

/**
 * The card in the pinned area, as the Downloads view places it.
 *
 * @param {object} download one of DOWNLOADS
 * @param {string} eyebrow the section's eyebrow: "Now", or "Interrupted" (Ds16)
 * @returns {import('lit-html').TemplateResult}
 */
const pinned = (download, eyebrow = 'Now') => SidePanelPinnedAreaComponent.render({
  slots: { eyebrow, default: CurrentDownloadCardComponent.render(cardOptions(download)) }
})

/**
 * @param {unknown} content
 * @param {string} [width]
 * @returns {import('lit-html').TemplateResult}
 */
const panel = (content, width = WIDTH) => html`<div class="${width} tw:border tw:border-line tw:bg-page">${content}</div>`

/**
 * One row of the list under the card. ListItem stands in for DownloadRow (#274), not on main yet: it draws the row's
 * thumbnail, title, link and state line, but not its bar nor its buttons.
 *
 * @param {object} download one of DOWNLOADS, or a finished one with its own facts
 * @returns {object} ListItem options
 */
const row = ({ state, word, title, link, format, facts }) => ({
  slots: {
    default: title,
    thumbnail: DocumentThumbnailComponent.render({ size: 'xsmall', values: { format } }),
    descriptions: [
      { slots: { icon: { values: { name: 'link' } }, default: link } },
      StateLabel.forDownload(state).descriptionWith({ word, facts })
    ]
  }
})

const finished = {
  state: 'onYourRemarkable',
  word: 'On your reMarkable',
  title: 'Slides from the talk',
  link: 'speakerdeck.example.com/talks/attention/slides.pdf',
  format: 'PDF',
  facts: 'PDF · 1.3 MB · /YoLeo · 10:42'
}

// A pinned area is a region named by its eyebrow, and axe wants every region's name to be unique on the page. A side
// panel pins one block at a time, so the names repeat only because these stories show several pinned areas at once.
const SEVERAL_PINNED_AREAS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  parameters: SEVERAL_PINNED_AREAS,
  render: () => showcase(section({
    title: 'CurrentDownloadCard',
    description: 'The download in progress, pinned above the side panel’s list: its thumbnail, title, link, state ' +
      'and bar. It has no buttons: the same download’s row in the list has them.'
  }, appearances(() => column(
    example('“Now” · sending (Ds01)', panel(pinned(DOWNLOADS.sending), PANEL_WIDTH)),
    example('“Interrupted” · after a restart, no format (Ds16)', panel(pinned(DOWNLOADS.interrupted, 'Interrupted'), PANEL_WIDTH))
  ))))
}

export const Playground = playground(CurrentDownloadCardComponent, {
  args: {
    state: 'sending',
    format: 'PDF',
    progressText: '64%',
    slots: cardOptions(DOWNLOADS.sending).slots
  },
  frame: card => html`<div class=${WIDTH}>${card}</div>`
})

export const States = {
  parameters: SEVERAL_PINNED_AREAS,
  render: () => showcase(section({
    title: 'States',
    description: 'A download under way: the state line takes the state’s tone and icon, and a paused download’s bar ' +
      'is muted.'
  }, appearances(() => column(
    example('Reading', panel(pinned(DOWNLOADS.reading), PANEL_WIDTH)),
    example('Sending', panel(pinned(DOWNLOADS.sending), PANEL_WIDTH)),
    example('Paused', panel(pinned(DOWNLOADS.paused), PANEL_WIDTH)),
    example('Interrupted', panel(pinned(DOWNLOADS.interrupted, 'Interrupted'), PANEL_WIDTH))
  ))))
}

export const LongTexts = {
  parameters: SEVERAL_PINNED_AREAS,
  render: () => showcase(section({
    title: 'Long texts',
    description: 'The title and the link stay on one line each, cut with … at the end; the bar keeps its percentage.'
  }, column(
    example('A long title and a long link', panel(pinned(LONG))),
    example('A link without spaces, in a narrow pane', panel(pinned({
      ...DOWNLOADS.sending,
      link: 'example-corp.com/investors/reports/annual/2025/annual-report-2025-with-every-appendix-and-the-auditors-letter.pdf'
    }), 'tw:w-[320px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page'))
  )))
}

export const InTheSidePanel = {
  render: () => showcase(section({
    title: 'In the side panel',
    description: 'Under the section header, pinned above the list at the side panel’s 400px. The list below has the same ' +
      'download’s row, whose buttons the card leaves out.'
  }, example('Downloads · “Now” (Ds01)', html`
    <div class="${WIDTH} tw:flex tw:flex-col tw:border tw:border-line tw:bg-page">
      ${SectionHeaderComponent.render({ slots: { title: 'Downloads', buttons: [{ variant: 'invisible', slots: { default: 'Select' } }] } })}
      ${pinned(DOWNLOADS.sending)}
      ${ListComponent.render({
        aria: { label: 'Downloads' },
        slots: {
          items: [
            row({ ...DOWNLOADS.sending, facts: `${DOWNLOADS.sending.format} · ${DOWNLOADS.sending.size} · /YoLeo` }),
            row({ ...DOWNLOADS.reading, facts: `${DOWNLOADS.reading.format} · ${DOWNLOADS.reading.size} · /YoLeo` }),
            row(finished)
          ]
        }
      })}
    </div>`)))
}
