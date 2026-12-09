import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../../.storybook/showcase.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ListDetailLayoutComponent } from '../layout/list_detail_layout_component.js'
import { SidePanelPinnedAreaComponent } from '../layout/side_panel_pinned_area_component.js'
import { DocumentDetailComponent } from './document_detail_component.js'

export default { title: 'Documents/DocumentDetail', parameters: { layout: 'fullscreen' } }

// The boards' panes (Om01, Os01, Om15, Os15, Om23, Os23), in the words a view would pass. The nearing and untraceable
// documents have no board of their own: their words and buttons are made up in the same style.

const icon = name => ({ values: { name } })

/**
 * A Button's options: its words, its icon and whatever the board adds.
 *
 * @param {string} word
 * @param {string} name the icon's
 * @param {object} [options] the Button's other options
 * @returns {object} Button options
 */
const button = (word, name, options = {}) => ({ ...options, slots: { default: word, leadingVisual: icon(name) } })

const RENAME = button('Rename', 'pencil')
const MOVE = button('Move', 'folder-move')
const TRASH = button('Trash', 'trash', { variant: 'invisible' })
const SEND_AGAIN = button('Send again', 'retry', { variant: 'primary' })
const REMOVE = button('Remove from the list', 'x', { variant: 'invisible' })

/**
 * The Source button: a link to the page the document came from, opened in a new tab.
 *
 * @param {string} href
 * @returns {object} Button options
 */
const source = href => button('Source', 'external', { tag: 'a', attributes: { href, target: '_blank' } })

const BOARDS = {
  onYourRemarkable: {
    state: 'onYourRemarkable',
    title: 'Attention Is All You Need',
    stateWord: 'On your reMarkable',
    buttons: [RENAME, MOVE, source('https://arxiv.org/pdf/1706.03762'), TRASH],
    details: [['Folder', '/YoLeo'], ['File', 'PDF · 2.2 MB · 15 pages'], ['Sent', 'Today'], ['Source', 'arxiv.org/pdf/1706.03762']]
  },
  nearing50Days: {
    state: 'nearing50Days',
    title: 'Annual report 2024',
    stateWord: 'Nearing 50 days',
    stateFacts: 'untouched for 46 days',
    buttons: [RENAME, MOVE, source('https://example-corp.com/investors/annual-report-2024.pdf'), TRASH],
    details: [['Folder', '/YoLeo/Reports'], ['File', 'PDF · 6.1 MB · 88 pages'], ['Sent', '21 Oct'], ['Source', 'example-corp.com/investors/annual-report-2024.pdf']]
  },
  gone: {
    state: 'gone',
    title: 'Conference programme',
    stateWord: 'Gone from your reMarkable',
    buttons: [SEND_AGAIN, source('https://conference.example.org/2026/programme.pdf'), REMOVE],
    details: [['Folder', '/YoLeo'], ['File', 'PDF · 1.4 MB · 12 pages'], ['Sent', '3 Nov'], ['Source', 'conference.example.org/2026/programme.pdf']]
  },
  untraceable: {
    state: 'untraceable',
    title: 'Lecture notes, week 3',
    stateWord: 'No longer traceable',
    buttons: [source('https://courses.example.edu/notes/week-3.pdf'), REMOVE],
    details: [['Folder', '/YoLeo/Lectures'], ['File', 'PDF · 0.8 MB · 9 pages'], ['Sent', '12 Sep'], ['Source', 'courses.example.edu/notes/week-3.pdf']]
  },
  long: {
    state: 'onYourRemarkable',
    title: 'A very long title for a paper about the attention mechanism in neural networks, its variants and what they learn over many layers',
    stateWord: 'On your reMarkable',
    buttons: [RENAME, MOVE, source('https://research.example.org/papers/2026/attention-mechanisms-variants-and-what-they-learn.pdf'), TRASH],
    details: [
      ['Folder', '/YoLeo/Papers to read/2026/Spring semester/Machine learning/Attention'],
      ['File', 'PDF · 14.8 MB · 212 pages'],
      ['Sent', 'Today'],
      ['Source', 'research.example.org/papers/2026/attention-mechanisms-variants-and-what-they-learn.pdf']
    ]
  }
}

/**
 * DocumentDetail options from a board.
 *
 * @param {object} board
 * @param {string} [surface]
 * @returns {object} DocumentDetail options
 */
const detailOptions = ({ state, title, stateWord, stateFacts, buttons, details }, surface = 'popup') => ({
  surface,
  values: { state, format: '' },
  slots: {
    title,
    state: stateWord,
    stateFacts,
    buttons,
    details: {
      slots: { items: details.map(([term, value]) => ({ truncate: term === 'Source', slots: { term, default: value } })) }
    }
  }
})

// Each surface's room for the pane, inside its padding, never wider than a narrow canvas. Width classes are written
// out in full, so Tailwind generates them.
const MANAGER = 'tw:w-[560px] tw:max-w-[calc(100vw-6rem)]'
const SIDE_PANEL = 'tw:w-[336px] tw:max-w-[calc(100vw-6rem)]'

/**
 * A pane at a surface's width; in light and dark panels, from md, never wider than half the canvas.
 *
 * @param {string} width
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (width, content) => html`<div class="${width} tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

const managerPane = board => pane(MANAGER, DocumentDetailComponent.render(detailOptions(board, 'manager')))
const sidePanelPane = board => pane(SIDE_PANEL, DocumentDetailComponent.render(detailOptions(board, 'sidePanel')))

export const Overview = {
  render: () => showcase(section({
    title: 'DocumentDetail',
    description: 'Everything about one document on the reMarkable: its heading with the state, the buttons that act ' +
      'on it and its details. The same pane on every surface; only the thumbnail and the title change size.'
  }, appearances(() => column(
    example('Manager · on your reMarkable (Om01)', managerPane(BOARDS.onYourRemarkable)),
    example('Side panel · on your reMarkable (Os01)', sidePanelPane(BOARDS.onYourRemarkable)))))
  )
}

// The playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = detailOptions(BOARDS.onYourRemarkable, 'manager')

export const Playground = playground(DocumentDetailComponent, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => html`<div class=${MANAGER}>${component}</div>`
})

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'The state line takes its icon and tone from StateLabel, and the view passes the buttons that fit: ' +
      'a document gone from the reMarkable can be sent again, from its source, or removed from the list.'
  }, appearances(() => column(
    example('On your reMarkable', sidePanelPane(BOARDS.onYourRemarkable)),
    example('Nearing 50 days', sidePanelPane(BOARDS.nearing50Days)),
    example('Gone, with Send again (Os15)', sidePanelPane(BOARDS.gone)),
    example('No longer traceable', sidePanelPane(BOARDS.untraceable)))))
  )
}

/**
 * The Manager's split around the pane, with the Documents list on its left.
 *
 * @param {unknown} detail what DocumentDetail.render() returns
 * @returns {import('lit-html').TemplateResult}
 */
const managerSplit = detail => html`
  <div class="tw:max-w-full tw:overflow-x-auto">
    <div class="tw:flex tw:h-[480px] tw:w-[1120px] tw:flex-col tw:border tw:border-line tw:bg-page">
      ${ListDetailLayoutComponent.render({
        slots: {
          list: ListComponent.render({
            aria: { label: 'Documents' },
            slots: {
              items: [
                { id: 'surfaces-attention', current: true, slots: { default: 'Attention Is All You Need' } },
                { id: 'surfaces-programme', slots: { default: 'Conference programme' } }
              ]
            }
          }),
          detail,
          placeholder: { slots: { visual: icon('file'), heading: 'Select a document', description: 'Its folder, size and pages appear here.' } }
        }
      })}
    </div>
  </div>`

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'Where the pane goes: the popup\'s drill-in, the side panel\'s pinned "Selected" area and the ' +
      'Manager\'s detail pane. The popup and the side panel draw a medium thumbnail and an xsmall title; the ' +
      'Manager a large thumbnail and a small title.'
  }, examples(
    // The popup's drill-in has no component yet: a plain box at its width stands in for it.
    example('Popup · drill-in', html`
      <div class="tw:w-[480px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-surface tw:px-8 tw:py-6">
        ${DocumentDetailComponent.render(detailOptions(BOARDS.onYourRemarkable, 'popup'))}
      </div>`),
    example('Side panel · pinned "Selected" area (Os01)', html`
      <div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page">
        ${SidePanelPinnedAreaComponent.render({
          slots: {
            eyebrow: 'Selected',
            close: { values: { label: 'Close the document’s details' } },
            default: DocumentDetailComponent.render(detailOptions(BOARDS.onYourRemarkable, 'sidePanel'))
          }
        })}
      </div>`)),
  example('Manager · detail pane (Om01)', managerSplit(DocumentDetailComponent.render(detailOptions(BOARDS.onYourRemarkable, 'manager')))))
  )
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'A long title is cut after two lines; a long folder wraps, and the source is cut on one line. The ' +
      'buttons wrap onto a second row when the side panel runs out of room.'
  }, column(
    example('Manager (Om23)', pane(MANAGER, DocumentDetailComponent.render(detailOptions(BOARDS.long, 'manager')))),
    example('Side panel (Os23)', pane(SIDE_PANEL, DocumentDetailComponent.render(detailOptions(BOARDS.long, 'sidePanel')))))
  ))
}
