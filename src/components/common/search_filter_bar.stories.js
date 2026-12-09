import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../.storybook/showcase.js'
import { SearchFilterBarController } from './search_filter_bar_controller.js'

export default { title: 'Common/SearchFilterBar', parameters: { layout: 'fullscreen' } }

const LABELS = { filterLabel: 'Filter', clearLabel: 'Clear filters' }

/** A token for a filter in use, as the views pass them. */
const token = label => ({ slots: { default: label }, values: { removeLabel: `Remove filter ${label}` } })

// Each area's Filter menu, as groups of choices: a title, the kind of choice, and its choices as [label, count].
// The Folder group's one item opens the folder picker dialog in the view (Q9); here it picks /YoLeo/Papers.
const FOLDER = { title: 'Folder', selection: 'none', choices: [['Any folder']] }
const PICKED_FOLDER = '/YoLeo/Papers'
const ANY_TIME = 'Any time'
const AREAS = {
  // Dp06
  downloads: {
    searchLabel: 'Search downloads',
    groups: [
      { title: 'State', selection: 'multiple', choices: [['In progress', '4'], ['On your reMarkable', '2'], ['Failed', '1'], ['Cancelled', '1']] },
      { title: 'When', selection: 'single', choices: [[ANY_TIME], ['Today'], ['Last 7 days'], ['Last 30 days']] },
      FOLDER
    ]
  },
  // Om06, without "In the trash", which is out
  documents: {
    searchLabel: 'Search documents',
    groups: [
      { title: 'State', selection: 'multiple', choices: [['On your reMarkable', '3'], ['Nearing 50 days', '1'], ['Gone or not traceable', '2']] },
      { title: 'Format', selection: 'multiple', choices: [['PDF'], ['EPUB']] },
      FOLDER
    ]
  },
  // Ns04
  notices: {
    searchLabel: 'Search notices',
    groups: [
      { selection: 'multiple', choices: [['Unread only', '4']] },
      {
        title: 'Kind',
        selection: 'multiple',
        choices: [['On your reMarkable', '1'], ['Failures', '2'], ['Downloads waiting', '1'], ['Connection', '1'], ['Nearing 50 days', '1'], ['Access withdrawn', '1']]
      },
      { title: 'When', selection: 'single', choices: [[ANY_TIME], ['Today'], ['Last 7 days']] }
    ]
  }
}

/**
 * A bar that keeps its query and filters, as a view does: a choice in the Filter menu adds or removes its token,
 * a token's remove button and "Clear filters" take them away, and the bar is rendered again each time.
 *
 * @param {object} options
 * @param {string} options.searchLabel
 * @param {{ title?: string, selection: string, choices: string[][] }[]} [options.groups] the Filter menu's; none, no menu
 * @param {string[]} [options.on] the filters on at first, by label; a When choice replaces Any time
 * @param {string} [options.query]
 * @returns {HTMLDivElement}
 */
const filterBar = ({ searchLabel, groups, on = [], query = '' }) => {
  const container = document.createElement('div')
  const filters = new Set(on)
  const singleChoices = groups?.filter(({ selection }) => selection === 'single').flatMap(({ choices }) => choices.map(([label]) => label)) ?? []
  // a When choice other than Any time is a filter too, removed back to Any time
  const isOn = label => label === ANY_TIME ? !singleChoices.some(choice => filters.has(choice)) : filters.has(label)

  const draw = () => render(SearchFilterBarController.render({
    values: { ...LABELS, searchLabel, query },
    slots: {
      menu: groups && {
        slots: {
          groups: groups.map(({ title, selection, choices }) => ({
            values: { selectionVariant: selection },
            slots: {
              title,
              items: choices.map(([label, count]) => ({
                values: { selected: selection !== 'none' && isOn(label) },
                data: { choice: label, selection },
                slots: {
                  default: label,
                  ...(count && { trailingText: count }),
                  ...(selection === 'none' && { leadingVisual: { values: { name: 'folder' } } })
                }
              }))
            }
          }))
        }
      },
      tokens: [...filters].map(label => ({ ...token(label), data: { filter: label } }))
    }
  }), container)

  const choose = ({ choice, selection }) => {
    if (selection === 'none') filters.add(PICKED_FOLDER)
    else if (selection === 'single') {
      singleChoices.forEach(label => filters.delete(label))
      if (choice !== ANY_TIME) filters.add(choice)
    } else if (filters.has(choice)) filters.delete(choice)
    else filters.add(choice)
    draw()
  }
  container.addEventListener('click', event => {
    const item = event.target.closest('[data-choice]')
    if (item) choose(item.dataset)
  })
  container.addEventListener('yo-common--label:remove', event => {
    filters.delete(event.target.dataset.filter)
    draw()
  })
  container.addEventListener('yo-common--search-filter-bar:clear', () => {
    filters.clear()
    draw()
  })
  container.addEventListener('input', event => {
    query = event.target.value
  })
  draw()
  return container
}

// Pane widths, never wider than the canvas: the popup's 480px, the side panel's 400px and the Manager's 480px list
// column; in the Overview, half the window each from md up, where light and dark sit side by side.
const POPUP = 'tw:w-[min(480px,calc(100vw-3rem))]'
const SIDE_PANEL = 'tw:w-[min(400px,calc(100vw-3rem))]'
const MANAGER = 'tw:w-[min(480px,calc(100vw-3rem))]'
const HALF = 'tw:w-[min(480px,calc(100vw-5.5rem))] tw:md:w-[min(480px,calc(50vw-5rem))]'

/**
 * A bar on top of its list's surface.
 *
 * @param {unknown} bar
 * @param {string} [width] the pane's width classes
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (bar, width = POPUP) => html`<div class="${width} tw:bg-page tw:border tw:border-line">${bar}</div>`

const TRY_IT = 'Type in the search, choose filters in the Filter menu, remove a token or clear them all: focus stays in the bar.'

export const Overview = {
  render: () => showcase(section(
    { title: 'SearchFilterBar', description: `The strip above a list: a search field and the Filter menu, with the filters on as removable tokens and "Clear filters". ${TRY_IT}` },
    appearances(() => column(
      example('No filters · Dp01', pane(filterBar(AREAS.downloads), HALF)),
      example('Filters on · Dp07', pane(filterBar({ ...AREAS.downloads, query: 'quarterly', on: ['Failed'] }), HALF)),
      example('Search only · Cp01', pane(filterBar({ searchLabel: 'Search sites' }), HALF))))))
}

export const Playground = playground(SearchFilterBarController, {
  args: {
    ...LABELS,
    searchLabel: 'Search downloads',
    query: 'quarterly',
    slots: {
      menu: { slots: { groups: [{ values: { selectionVariant: 'multiple' }, slots: { title: 'State', items: [{ values: { selected: true }, slots: { default: 'Failed', trailingText: '1' } }] } }] } },
      tokens: [token('Failed')]
    }
  },
  frame: bar => pane(bar)
})

export const FiltersOn = {
  name: 'Filters on',
  render: () => showcase(section(
    { title: 'Filters on', description: `One token per filter in use, the chosen folder included, then "Clear filters"; the Filter button counts them, and a long row wraps. ${TRY_IT}` },
    column(
      example('One filter · Dp07', pane(filterBar({ ...AREAS.downloads, on: ['Failed'] }))),
      example('Several filters', pane(filterBar({ ...AREAS.downloads, on: ['In progress', 'Failed', 'Last 7 days'] }))),
      example('A folder · Q9', pane(filterBar({ ...AREAS.downloads, on: [PICKED_FOLDER] }))),
      example('Many filters, wrapping', pane(filterBar({
        ...AREAS.notices,
        on: ['Unread only', 'On your reMarkable', 'Failures', 'Downloads waiting', 'Connection', 'Access withdrawn', 'Today']
      }), SIDE_PANEL)))))
}

/** Opens the first Filter menu of the story as a click does, so the preview and the accessibility check show it open. */
const openFirstMenu = async ({ canvasElement }) => {
  await userEvent.click(canvasElement.querySelector('[popovertarget]'))
  await waitFor(() => expect(canvasElement.querySelector('[role="menu"]').matches(':popover-open')).toBe(true))
}

// Room under the open menu, so it covers no other example.
const roomBelow = content => html`<div class="tw:pb-96">${content}</div>`

export const Areas = {
  render: () => showcase(section(
    { title: 'Areas', description: 'Each area\'s bar, on top of its list in the popup, the side panel and the Manager\'s list column; Configurations has the search alone (Cp01 places it inside its list, under "Sites": the view\'s choice). The first Filter menu shows open, as on Dp06.' },
    column(
      example('Downloads · popup · Dp06', roomBelow(pane(filterBar(AREAS.downloads)))),
      example('Downloads · side panel', pane(filterBar(AREAS.downloads), SIDE_PANEL)),
      example('Downloads · Manager', pane(filterBar(AREAS.downloads), MANAGER)),
      example('Documents · popup', pane(filterBar(AREAS.documents))),
      example('Documents · Manager · Om06', pane(filterBar({ ...AREAS.documents, on: ['Nearing 50 days'] }), MANAGER)),
      example('Notices · side panel · Ns04', pane(filterBar({ ...AREAS.notices, on: ['Unread only'] }), SIDE_PANEL)),
      example('Notices · popup', pane(filterBar(AREAS.notices))),
      example('Configurations · popup · Cp01', pane(filterBar({ searchLabel: 'Search sites' }))),
      example('Configurations · Manager', pane(filterBar({ searchLabel: 'Search sites' }), MANAGER))))),
  play: openFirstMenu
}
