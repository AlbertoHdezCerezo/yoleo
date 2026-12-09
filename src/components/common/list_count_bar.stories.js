import { html, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../.storybook/showcase.js'
import { ListController } from './list_controller.js'
import { ListCountBarController } from './list_count_bar_controller.js'
import { SearchFilterBarController } from './search_filter_bar_controller.js'

export default { title: 'Common/ListCountBar', parameters: { layout: 'fullscreen' } }

const LABELS = { selectLabel: 'Select', cancelLabel: 'Cancel' }

// Each list's rows, as the select-mode boards show them.
const AREAS = {
  downloads: {
    noun: 'downloads',
    rows: ['Annual report 2025', 'Attention Is All You Need', 'Quarterly letter, Q3', 'The Wealth of Nations', 'Annual report 2024']
  },
  documents: {
    noun: 'documents',
    rows: ['Quarterly letter, Q2', 'Lecture 4: Sorting', 'Field notes on mosses', 'Annual report 2024']
  },
  notices: {
    noun: 'notices',
    rows: ['Couldn\'t send "Quarterly letter, Q3"', 'On your reMarkable: "Annual report 2025"', 'YoLeo is not connected']
  }
}

/**
 * The count, as a view words it: all the rows, or the rows a search or a filter leaves out of all of them.
 *
 * @param {number} shown
 * @param {number} total
 * @param {string} noun
 * @returns {string}
 */
const countOf = (shown, total, noun) => shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`

// Pane widths, never wider than the canvas: the side panel's 344px list, the popup's 424px and the Manager's 480px
// list column; in the Overview, half the window each from md up, where light and dark sit side by side.
const SIDE_PANEL = 'tw:w-[min(344px,calc(100vw-3rem))]'
const POPUP = 'tw:w-[min(424px,calc(100vw-3rem))]'
const MANAGER = 'tw:w-[min(480px,calc(100vw-3rem))]'
const HALF = 'tw:w-[min(424px,calc(100vw-5.5rem))] tw:md:w-[min(424px,calc(50vw-5rem))]'

/**
 * A list as a view puts it together: its search, the count bar and the rows. A list that selects keeps whether it is
 * selecting, as a view does: Select starts select mode, Cancel ends it, and everything is rendered again each time.
 *
 * @param {object} options
 * @param {string} options.noun
 * @param {string[]} options.rows the titles of the rows shown
 * @param {number} [options.total] how many rows there are before a search or a filter; the rows shown by default
 * @param {string} [options.query]
 * @param {boolean} [options.selects] whether the list selects; the bar shows the count alone when it doesn't
 * @param {boolean} [options.selecting] whether it starts in select mode
 * @param {string} [options.width] the pane's width classes
 * @returns {HTMLDivElement}
 */
const listView = ({ noun, rows, total = rows.length, query = '', selects = true, selecting = false, width = POPUP }) => {
  const container = document.createElement('div')
  container.className = `${width} tw:bg-page tw:border tw:border-line`
  const draw = () => render(html`
    ${SearchFilterBarController.render({ values: { searchLabel: `Search ${noun}`, query } })}
    ${ListCountBarController.render({ selecting, values: { countLabel: countOf(rows.length, total, noun), ...(selects && LABELS) } })}
    ${ListController.render({
      aria: { label: noun },
      selecting,
      slots: { items: rows.map(title => ({ values: { selectLabel: `Select ${title}` }, slots: { default: title } })) }
    })}`, container)

  container.addEventListener('yo-common--list-count-bar:select', () => {
    selecting = true
    draw()
  })
  container.addEventListener('yo-common--list-count-bar:cancel', () => {
    selecting = false
    draw()
  })
  draw()
  return container
}

// The Downloads rows a search for "report" leaves, out of all five.
const REPORTS = { noun: 'downloads', rows: ['Annual report 2025', 'Annual report 2024'], total: 5 }

const TRY_IT = 'Press Select to start select mode, and Cancel to end it: the button keeps the focus.'

export const Overview = {
  render: () => showcase(section(
    { title: 'ListCountBar', description: `The strip on top of every list, under its search: how many rows the list shows and, on a list that selects, Select, which reads Cancel while selecting. ${TRY_IT}` },
    appearances(() => column(
      example('At rest · Downloads', listView({ ...AREAS.downloads, width: HALF })),
      example('Selecting · Downloads', listView({ ...AREAS.downloads, selecting: true, width: HALF }))))))
}

export const Playground = playground(ListCountBarController, {
  args: { countLabel: '5 downloads', ...LABELS },
  frame: bar => html`<div class="${POPUP} tw:bg-page tw:border tw:border-line">${bar}</div>`
})

export const Filtered = {
  render: () => showcase(section(
    { title: 'Filtered', description: 'While a search or a filter is on, the count says how many rows it leaves out of all of them, worded by the view.' },
    column(
      example('A search · Downloads', listView({ ...REPORTS, query: 'report' })),
      example('A search, selecting · Downloads', listView({ ...REPORTS, query: 'report', selecting: true })))))
}

export const CountAlone = {
  name: 'Count alone',
  render: () => showcase(section(
    { title: 'Count alone', description: 'A list that never selects, such as Notices, passes neither label: the bar shows the count alone.' },
    column(
      example('Notices · popup', listView({ ...AREAS.notices, selects: false })),
      example('Notices · with a search', listView({ noun: 'notices', rows: AREAS.notices.rows.slice(0, 1), total: 12, selects: false, query: 'quarterly' })))))
}

export const Surfaces = {
  render: () => showcase(section(
    { title: 'Surfaces', description: `The same bar in the side panel's 344px list, the popup's 424px and the Manager's 480px list column. ${TRY_IT}` },
    column(
      example('Side panel · Downloads', listView({ ...AREAS.downloads, width: SIDE_PANEL })),
      example('Popup · Documents', listView({ ...AREAS.documents, width: POPUP })),
      example('Manager · Documents, selecting', listView({ ...AREAS.documents, selecting: true, width: MANAGER })))))
}
