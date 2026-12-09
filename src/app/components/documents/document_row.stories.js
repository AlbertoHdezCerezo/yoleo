import { html } from 'lit-html'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ListCountBarComponent } from '../../../lib/ui_framework/components/list_count_bar_component.js'
import { SelectionPanelComponent } from '../../../lib/ui_framework/components/selection_panel_component.js'
import DocumentRow from './document_row.js'

// No Playground: DocumentRow is not a component, only the options it gives a ListItem.
export default { title: 'Documents/DocumentRow', parameters: { layout: 'fullscreen' } }

/**
 * Stands in for the view's `boundMethodToChildComponent(method)`: nothing runs it here, so the rows' buttons only show
 * what they would run.
 *
 * @param {string} method
 * @returns {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} what the view's
 *   `boundMethodToChildComponent(method)` gives
 */
const press = method => ({ identifier: 'yo-documents--documents', method })

/** Each inline action's words, as the view passes them. */
const ACTION_LABELS = { rename: 'Rename', move: 'Move', sendAgain: 'Send again' }

/** The inline actions the view passes for each state. */
const STATE_ACTIONS = {
  onYourRemarkable: ['rename', 'move'],
  nearing50Days: ['rename', 'move'],
  gone: ['sendAgain'],
  untraceable: ['sendAgain']
}

const icon = name => ({ values: { name } })
const item = (words, iconName, options = {}) => ({ ...options, slots: { default: words, leadingVisual: icon(iconName) } })

/** Op04's row menu, for a document on the reMarkable. It repeats the inline actions, so the side panel loses nothing. */
const ON_THE_REMARKABLE_MENU = {
  label: 'More actions',
  groups: [
    {
      slots: {
        items: [
          item('Rename', 'pencil'),
          item('Move', 'folder-move'),
          item('Open the source link', 'external'),
          item('Go to the download', 'list')
        ]
      }
    },
    {
      slots: {
        items: [
          item('Move to the trash', 'trash'),
          item('Delete for good…', 'x', { variant: 'danger' })
        ]
      }
    }
  ]
}

/** The row menu of a document no longer on the reMarkable. "Restore" and "In the trash" are out (decision 2). */
const NOT_ON_THE_REMARKABLE_MENU = {
  label: 'More actions',
  groups: [
    {
      slots: {
        items: [
          item('Send again', 'retry'),
          item('Open the source link', 'external'),
          item('Go to the download', 'list')
        ]
      }
    },
    { slots: { items: [item('Remove from the list…', 'x', { variant: 'danger' })] } }
  ]
}

const MENUS = {
  onYourRemarkable: ON_THE_REMARKABLE_MENU,
  nearing50Days: ON_THE_REMARKABLE_MENU,
  gone: NOT_ON_THE_REMARKABLE_MENU,
  untraceable: NOT_ON_THE_REMARKABLE_MENU
}

/**
 * A document as the boards draw it, in the words a view would pass.
 *
 * @typedef {object} DocumentFixture
 * @property {string} key keeps the rows' ids apart
 * @property {string} state
 * @property {string} title
 * @property {string} [format] the format tile's word, when YoLeo has no preview
 * @property {string} [folder]
 * @property {string} facts
 * @property {string} word
 * @property {string} sent
 * @property {string} [explanation]
 */

/** @type {Record<string, DocumentFixture>} */
const DOCUMENTS = {
  attention: { key: 'attention', state: 'onYourRemarkable', title: 'Attention Is All You Need', folder: '/YoLeo/Papers to read', facts: 'PDF · 2.2 MB · 15 pages', word: 'On your reMarkable', sent: 'Sent today' },
  mosses: { key: 'mosses', state: 'onYourRemarkable', title: 'A field guide to mosses', format: 'EPUB', folder: '/YoLeo/Books', facts: 'EPUB · 4.8 MB', word: 'On your reMarkable', sent: 'Sent yesterday' },
  letter: { key: 'letter', state: 'nearing50Days', title: 'Quarterly letter, Q2', folder: '/YoLeo', facts: 'PDF · 410 KB · 6 pages', word: 'Nearing 50 days', sent: 'Sent 2 Oct', explanation: 'Tracked for 3 more days.' },
  lecture: { key: 'lecture', state: 'gone', title: 'Lecture notes, week 3', facts: 'PDF · 2.8 MB · 30 pages', word: 'Gone from your reMarkable', sent: 'Sent 21 Sep', explanation: 'Deleted on the tablet or in the cloud.' },
  programme: { key: 'programme', state: 'untraceable', title: 'Conference programme', facts: 'PDF · 1.1 MB · 8 pages', word: 'No longer traceable', sent: 'Sent 4 Aug', explanation: 'Untouched for 50 days, so YoLeo lost track of it.' }
}

/** Op01's list: documents on the reMarkable, the EPUB tile, one nearing 50 days, and the two kinds no longer there. */
const OP01 = Object.values(DOCUMENTS)

/** Op23's long texts: a title over two lines, a deep folder, long facts and an explanation that wraps. */
const LONG = [
  {
    key: 'long-proceedings',
    state: 'nearing50Days',
    title: 'Proceedings of the twelfth international conference on the typography of electronic paper, with the ' +
      'workshop papers, the posters and the panel transcripts',
    folder: '/YoLeo/Conferences/Typography of electronic paper/Proceedings/Papers to read/2026',
    facts: 'PDF · 96.2 MB · 1,284 pages · with the workshop papers and the posters',
    word: 'Nearing 50 days',
    sent: 'Sent 2 Oct at 10:48',
    explanation: 'Tracked for 3 more days. Open it on your reMarkable, or send it again, to keep YoLeo following it ' +
      'after that.'
  },
  {
    key: 'long-bericht',
    state: 'gone',
    title: 'Ein sehr langer Dateiname ohne Leerzeichen: Jahresabschlussberichtszusammenfassungsentwurf2026',
    facts: 'PDF · 12.4 MB · 212 pages',
    word: 'Gone from your reMarkable',
    sent: 'Sent 21 Sep at 09:15',
    explanation: 'Deleted on the tablet or in the cloud. Send it again to put a new copy in the folder it was in.'
  }
]

/**
 * A document's row options, with what the view passes and the options on top.
 *
 * @param {string} prefix keeps ids apart when a story shows a list twice
 * @param {DocumentFixture} entry
 * @param {object} [options] selected, current, inline
 * @returns {object} ListItem options
 */
const rowOf = (prefix, { key, state, title, format, folder, facts, word, sent, explanation }, options = {}) => DocumentRow.forDocument(state).itemWith({
  id: `${prefix}-${key}`,
  title,
  ...(format !== undefined && { format }),
  ...(folder !== undefined && { folder }),
  facts,
  word,
  sent,
  ...(explanation !== undefined && { explanation }),
  selectLabel: `Select ${title}`,
  ...(options.inline !== false && {
    actions: Object.fromEntries(STATE_ACTIONS[state].map(name => [name, { label: ACTION_LABELS[name], press: press(name) }]))
  }),
  menu: MENUS[state],
  select: press('toggleSelection'),
  open: press('showDetails'),
  ...options
})

/** The Documents batch operations, as on the select-mode boards. */
const BATCH_ACTIONS = [
  { slots: { items: [item('Move…', 'folder-move'), item('Move to the trash', 'trash'), item('Remove from the list', 'x')] } },
  { slots: { items: [item('Delete for good…', 'trash', { variant: 'danger' })] } }
]

/**
 * Rows in a List, as the view will place them, at a width; never wider than the canvas: the count bar on top, then
 * the rows. In select mode the bar reads Cancel, every row shows its checkbox instead of its buttons, and the
 * selection panel floats under the rows, which keep room below them. Width classes are passed written out in full,
 * so Tailwind generates them.
 *
 * @param {object[]} items ListItem options
 * @param {object} [options]
 * @param {string} [options.prefix] keeps ids apart when a story shows a list twice
 * @param {string} [options.width] a `tw:w-[…]` class
 * @param {boolean} [options.selecting] select mode
 * @returns {import('lit-html').TemplateResult}
 */
const list = (items, { prefix = 'documents', width = 'tw:w-[440px]', selecting = false } = {}) => {
  const count = items.filter(entry => entry.selected).length
  return html`
    <div class="${width} tw:relative tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line ${selecting ? 'tw:pb-18' : ''}">
      ${ListCountBarComponent.render({
        id: `${prefix}-count`,
        selecting,
        values: { countLabel: items.length === 1 ? '1 document' : `${items.length} documents`, selectLabel: 'Select', cancelLabel: 'Cancel' }
      })}
      ${ListComponent.render({ aria: { label: 'Documents' }, selecting, slots: { items } })}
      ${selecting
        ? SelectionPanelComponent.render({
          id: `${prefix}-panel`,
          values: {
            selecting,
            count,
            total: items.length,
            countLabel: `${count} selected`,
            label: 'Selection',
            selectAllLabel: 'Select all documents',
            cancelLabel: 'Cancel',
            actionsLabel: 'Actions',
            actionsHint: 'Tick at least one document',
            startLabel: 'Selecting documents.',
            cancelledLabel: 'Selection cancelled.',
            returnFocusId: `${prefix}-count-button`
          },
          slots: { menu: { slots: { groups: BATCH_ACTIONS } } }
        })
        : ''}
    </div>`
}

export const Overview = {
  render: () => showcase(section({
    title: 'DocumentRow',
    description: 'One document YoLeo sent as a row of the Documents list (Op01): the cover, the title, the folder, ' +
      'the file\'s facts, the state with when it was sent, an explanation when the state needs one, the state\'s ' +
      'inline actions and More, under the list\'s count bar. Not a component: it gives a ListItem its options.'
  }, appearances(appearance => list(OP01.map(entry => rowOf(`overview-${appearance}`, entry)), { prefix: `overview-${appearance}` }))))
}

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'DocumentRow.forDocument(state), one row per state: a document on the reMarkable shows its folder, ' +
      'one nearing 50 days says how long it stays tracked, and one gone or no longer traceable is dimmed, explains ' +
      'why and offers to send it again. The EPUB has no preview, so it shows its format tile.'
  }, appearances(appearance => column(...OP01.map(entry =>
    example(entry.format ? `${entry.state} · ${entry.format} tile` : entry.state,
      list([rowOf(`states-${appearance}`, entry)], { prefix: `states-${appearance}-${entry.key}` })))))))
}

export const Selecting = {
  name: 'Select mode',
  render: () => showcase(section({
    title: 'Select mode',
    description: 'After Select: every row shows its checkbox and drops its inline actions and More, so nothing acts ' +
      'on one document alone; two are ticked, on the sunk fill. The count bar reads Cancel, and the selection panel ' +
      'floats under the rows, its Actions menu holding the Documents batch operations. Out of select mode no row ' +
      'shows a checkbox.'
  }, appearances(appearance => list(OP01.map(entry => rowOf(`selecting-${appearance}`, entry, {
    selected: [DOCUMENTS.mosses, DOCUMENTS.lecture].includes(entry)
  })), { prefix: `selecting-${appearance}`, selecting: true }))))
}

export const Current = {
  render: () => showcase(section({
    title: 'Current',
    description: 'The open row in the Manager (Om01): the document whose details show beside the list, on the sunk ' +
      'fill with the ink bar.'
  }, appearances(appearance => list(OP01.map(entry => rowOf(`current-${appearance}`, entry, {
    current: entry === DOCUMENTS.attention
  })), { prefix: `current-${appearance}`, width: 'tw:w-[480px]' }))))
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'Op23: the title cuts after two lines and shows in full in its tooltip, the folder is shortened in ' +
      'the middle, the facts and state lines cut at the end, and the explanation wraps.'
  }, list(LONG.map(entry => rowOf('long', entry)), { prefix: 'long', width: 'tw:w-[424px]' })))
}

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'The same list in the popup and the Manager\'s list column, with the inline actions, and in the side ' +
      'panel (Os01) without them: there More holds every action. In select mode the side panel\'s list shows no ' +
      'pinned document, and the selection panel fits its 344px without wrapping.'
  }, column(
    example('Popup · 424px', list(OP01.map(entry => rowOf('popup', entry)), { prefix: 'popup', width: 'tw:w-[424px]' })),
    example('Manager list column · 480px', list(OP01.map(entry => rowOf('manager', entry)), { prefix: 'manager', width: 'tw:w-[480px]' })),
    example('Side panel · 344px · inline: false', list(OP01.map(entry => rowOf('side-panel', entry, { inline: false })), { prefix: 'side-panel', width: 'tw:w-[344px]' })),
    example('Side panel · 344px · select mode', list(OP01.map(entry => rowOf('side-panel-selecting', entry, {
      inline: false,
      selected: [DOCUMENTS.mosses, DOCUMENTS.lecture].includes(entry)
    })), { prefix: 'side-panel-selecting', width: 'tw:w-[344px]', selecting: true }))
  )))
}
