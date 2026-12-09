import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ListController } from './list_controller.js'
import { ListCountBarController } from './list_count_bar_controller.js'
import { SelectionPanelController } from './selection_panel_controller.js'

export default { title: 'Common/SelectionPanel', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const item = (label, name, options = {}) => ({ ...options, slots: { default: label, leadingVisual: icon(name) } })

// The batch operations of the screens: Dp12 for downloads, the Manager's Documents for documents.
const DOWNLOAD_ACTIONS = [
  { slots: { items: [item('Pause', 'pause'), item('Resume', 'play'), item('Cancel downloads', 'x')] } },
  { slots: { items: [item('Send again', 'retry'), item('Remove from the list…', 'trash', { variant: 'danger' })] } }
]
const DOCUMENT_ACTIONS = [
  { slots: { items: [item('Move to a folder…', 'folder-move'), item('Open in Documents', 'file')] } },
  { slots: { items: [item('Delete for good…', 'trash', { variant: 'danger' })] } }
]

/** Rows as [key, title, what the row says under it]. */
const DOWNLOADS = [
  ['attention', 'Attention is all you need', 'arxiv.org · Downloaded'],
  ['annotated', 'The annotated transformer', 'Web page · Failed'],
  ['scaling', 'Scaling laws for neural language models', 'arxiv.org · In progress'],
  ['parrots', 'On the dangers of stochastic parrots', 'Web page · Downloaded'],
  ['bert', 'BERT: pre-training of deep bidirectional transformers', 'arxiv.org · Paused']
]
const DOCUMENTS = [
  ['report', 'Annual report 2025', '/YoLeo/Work · 42 pages'],
  ['thesis', 'Thesis draft, chapter 3', '/YoLeo/Papers · 18 pages'],
  ['recipes', 'Sourdough notes', '/YoLeo · 4 pages'],
  ['manual', 'reMarkable user manual', '/YoLeo/Manuals · 96 pages'],
  ['letter', 'Letter to the council', '/YoLeo · 2 pages']
]

const LABELS = { label: 'Selection', cancelLabel: 'Cancel', actionsLabel: 'Actions', cancelledLabel: 'Selection cancelled.' }

// Pane widths, never wider than the canvas: the side panel's 344px list, the popup's 424px and the Manager's 480px
// list column; in the Overview, half the window each from md up, where light and dark sit side by side.
const SIDE_PANEL = 'tw:w-[min(344px,calc(100vw-3rem))]'
const POPUP = 'tw:w-[min(424px,calc(100vw-3rem))]'
const MANAGER = 'tw:w-[min(480px,calc(100vw-3rem))]'
const HALF = 'tw:w-[min(480px,calc(100vw-3rem))] tw:md:w-[min(480px,calc(50vw-5rem))]'

/**
 * A sample list area that keeps select mode and the selection, as a view does: the count bar's Select starts select
 * mode and puts the focus on the first row's checkbox; ticking a row, select all and its untick change the
 * selection; Cancel, in the count bar or the panel, or Escape ends select mode and clears it. The area renders again
 * each time, with the panel floating over the rows, which keep room below them while selecting.
 *
 * @param {object} options
 * @param {string} options.prefix makes the area's ids unique on the page
 * @param {boolean} [options.selecting] whether it starts in select mode
 * @param {string[]} [options.selected] the keys of the rows selected at first
 * @param {string[][]} [options.rows]
 * @param {string} [options.noun] what the rows are, in the plural
 * @param {object[]} [options.groups] the Actions menu's groups
 * @param {string} [options.size] the area's height classes
 * @param {string} [options.width] the pane's width classes
 * @returns {HTMLDivElement}
 */
const listArea = ({
  prefix,
  selecting = true,
  selected = ['attention', 'scaling'],
  rows = DOWNLOADS,
  noun = 'downloads',
  groups = DOWNLOAD_ACTIONS,
  size = 'tw:h-96',
  width = HALF
}) => {
  const container = document.createElement('div')
  // A width of its own: an example shrinks to its content.
  container.className = width
  const state = new Set(selecting ? selected : [])
  const one = noun.replace(/s$/, '')
  const draw = () => render(html`
    <div class="tw:relative tw:flex tw:flex-col ${size} tw:overflow-hidden tw:bg-page tw:border tw:border-line">
      ${ListCountBarController.render({
        id: `${prefix}-count`,
        selecting,
        values: { countLabel: `${rows.length} ${noun}`, selectLabel: 'Select', cancelLabel: 'Cancel' }
      })}
      <div class="tw:flex-1 tw:overflow-auto ${selecting ? 'tw:pb-18' : ''}">
        ${ListController.render({
          aria: { label: noun },
          selecting,
          slots: {
            items: rows.map(([key, title, meta]) => ({
              id: `${prefix}-${key}`,
              selected: state.has(key),
              values: { selectLabel: `Select ${title}` },
              slots: { default: title, descriptions: [{ slots: { default: meta } }], trailingActions: [{ values: { label: 'More' }, slots: { icon: icon('more') } }] }
            }))
          }
        })}
      </div>
      ${SelectionPanelController.render({
        id: `${prefix}-panel`,
        values: {
          ...LABELS,
          selecting,
          count: state.size,
          total: rows.length,
          countLabel: `${state.size} selected`,
          selectAllLabel: `Select all ${noun}`,
          actionsHint: `Tick at least one ${one}`,
          startLabel: `Selecting ${noun}.`,
          returnFocusId: `${prefix}-count-button`
        },
        slots: { menu: { slots: { groups } } }
      })}
    </div>`, container)
  const stopSelecting = () => {
    selecting = false
    state.clear()
    draw()
  }
  container.addEventListener('yo-common--list-count-bar:select', () => {
    selecting = true
    draw()
    container.querySelector('li input[type="checkbox"]').focus()
  })
  container.addEventListener('yo-common--list-count-bar:cancel', stopSelecting)
  container.addEventListener('yo-common--selection-panel:cancel', stopSelecting)
  container.addEventListener('keydown', event => {
    // an open menu takes Escape first
    if (event.key !== 'Escape' || !selecting || event.target.closest('[role="menu"]')) return
    stopSelecting()
  })
  container.addEventListener('yo-common--list-item:select', event => {
    const key = event.target.id.slice(prefix.length + 1)
    if (event.detail.selected) state.add(key)
    else state.delete(key)
    draw()
  })
  container.addEventListener('yo-common--selection-panel:select-all', () => {
    rows.forEach(([key]) => state.add(key))
    draw()
  })
  container.addEventListener('yo-common--selection-panel:clear', () => {
    state.clear()
    draw()
  })
  draw()
  return container
}

const ALL = DOWNLOADS.map(([key]) => key)

const states = appearance => examples(
  example('Just started · 0 selected', listArea({ prefix: `${appearance}-none`, selected: [] })),
  example('Some selected · the dash', listArea({ prefix: `${appearance}-some` })),
  example('All selected · ticked', listArea({ prefix: `${appearance}-all`, selected: ALL })))

const TRY_IT = 'Tick rows, select all, Cancel or Escape, then Select again: the sample view keeps select mode and ' +
  'the selection, and renders the area again.'

export const Overview = {
  render: () => showcase(section({
    title: 'SelectionPanel',
    description: 'Floats at the bottom centre of a list for as long as it is in select mode: select all (a dash ' +
      'while only some rows are), the count, Cancel, and Actions, which opens a menu of the list\'s batch operations ' +
      'upwards. At 0 selected Actions is unavailable, and says why. The light column\'s last example shows its menu ' +
      `open. ${TRY_IT}`
  }, appearances(appearance => html`
    ${group('States', states(appearance))}
    ${group('Actions menu open', examples(example('Menu open · as on Dp12', listArea({ prefix: `${appearance}-menu`, selected: ['attention', 'annotated'] }))))}`))),
  play: async ({ canvasElement }) => {
    const trigger = canvasElement.querySelector('#light-menu-panel-actions-trigger')
    trigger.closest('[role="toolbar"]').scrollIntoView({ block: 'end' })
    await userEvent.click(trigger)
    await waitFor(() => expect(canvasElement.querySelector('#light-menu-panel-actions-list').matches(':popover-open')).toBe(true))
  }
}

export const Playground = playground(SelectionPanelController, {
  args: {
    ...LABELS,
    selecting: true,
    count: 2,
    total: 5,
    countLabel: '2 selected',
    selectAllLabel: 'Select all downloads',
    actionsHint: 'Tick at least one download',
    startLabel: 'Selecting downloads.',
    returnFocusId: 'playground-count-button',
    slots: { menu: { slots: { groups: DOWNLOAD_ACTIONS } } }
  },
  // the layer is absolute: it needs a list area to sit at the bottom of
  frame: component => html`
    <div class="tw:relative ${MANAGER} tw:h-48 tw:bg-page tw:border tw:border-line">
      ${ListCountBarController.render({ id: 'playground-count', selecting: true, values: { countLabel: '5 downloads', selectLabel: 'Select', cancelLabel: 'Cancel' } })}
      ${component}
    </div>`
})

export const NothingSelected = {
  name: 'Nothing selected',
  render: () => showcase(section({
    title: 'Nothing selected',
    description: 'Select mode has just started: the panel is there from the start, at 0 selected, and the status ' +
      'region says "Selecting downloads. 0 selected". Actions is dimmed but keeps the focus, its menu doesn\'t open, ' +
      'and its tooltip, which also describes it to screen readers, says to tick at least one download.'
  }, appearances(appearance => examples(example('0 of 5 · Actions unavailable', listArea({ prefix: `${appearance}-nothing`, selected: [] }))))))
}

export const SomeSelected = {
  render: () => showcase(section({
    title: 'Some selected',
    description: 'Two of five downloads, as on Dp11: select all shows the dash, and the count says how many. ' +
      'Ticking select all from the dash selects every row.'
  }, appearances(appearance => examples(example('2 of 5 · the dash', listArea({ prefix: `${appearance}-some` }))))))
}

export const AllSelected = {
  render: () => showcase(section({
    title: 'All selected',
    description: 'Every row: select all is ticked. Unticking it clears the selection; the panel stays, at 0 selected, ' +
      'until select mode ends.'
  }, appearances(appearance => examples(example('5 of 5 · ticked', listArea({ prefix: `${appearance}-all`, selected: ALL }))))))
}

export const MenuOpen = {
  render: () => showcase(section({
    title: 'Menu open',
    description: 'Actions opens the batch operations above the panel, lined up with its right edge, as on Dp12. ' +
      'Downloads\' reads "Cancel downloads", so it isn\'t mistaken for the panel\'s Cancel. The danger item comes ' +
      'last, after a divider, and ends with an ellipsis: the view asks before it runs.'
  }, html`
    <div class="tw:flex tw:min-h-[calc(100vh-180px)] tw:flex-col tw:justify-end">
      ${examples(example('Downloads · Pause, Resume, Cancel downloads, Send again, Remove from the list', listArea({ prefix: 'menu' })))}
    </div>`)),
  // at the bottom of the window, as in the popup, the menu opens above the panel
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('#menu-panel-actions-trigger'))
    await waitFor(() => expect(canvasElement.querySelector('#menu-panel-actions-list').matches(':popover-open')).toBe(true))
  }
}

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'About 300px wide, the panel fits the side panel\'s 344px list, the popup\'s 424px and the ' +
      'Manager\'s 480px list column without wrapping. The rows scroll under it, and keep room below the last one, so ' +
      `no row stays covered. ${TRY_IT}`
  }, column(
    example('Side panel · Downloads, 2 of 5', listArea({ prefix: 'side-panel', width: SIDE_PANEL })),
    example('Popup · Downloads, nothing selected', listArea({ prefix: 'popup', selected: [], width: POPUP })),
    example('Manager · Documents, 3 of 5', listArea({
      prefix: 'manager',
      rows: DOCUMENTS,
      selected: ['report', 'thesis', 'manual'],
      noun: 'documents',
      groups: DOCUMENT_ACTIONS,
      size: 'tw:h-80',
      width: MANAGER
    })))))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Select, then Enter or Space, starts select mode with the focus on the first row\'s checkbox; Tab ' +
      'goes row to row. The panel is one Tab stop, a toolbar: Left and Right move between select all, Cancel and ' +
      'Actions and wrap, Home and End go to the ends, and Tab comes back to the control used last. Down or Up on ' +
      'Actions opens the menu, whose arrows are its own; Escape closes it and gives focus back to Actions. Escape ' +
      'anywhere else ends select mode.'
  }, examples(example('Downloads · at rest', listArea({ prefix: 'keyboard', selecting: false }))))),
  play: async ({ canvasElement }) => {
    const select = canvasElement.querySelector('#keyboard-count-button')
    select.focus()
    await userEvent.keyboard('{Enter}')
    const [first, second] = canvasElement.querySelectorAll('li input[type="checkbox"]')
    await expect(document.activeElement).toBe(first)
    await userEvent.keyboard(' ')
    await userEvent.tab()
    await expect(document.activeElement).toBe(second)
    await userEvent.keyboard(' ')
    const selectAll = canvasElement.querySelector('#keyboard-panel-select-all input')
    const cancel = canvasElement.querySelector('#keyboard-panel-cancel')
    const actions = canvasElement.querySelector('#keyboard-panel-actions-trigger')
    const list = canvasElement.querySelector('#keyboard-panel-actions-list')
    selectAll.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(document.activeElement).toBe(cancel)
    await userEvent.keyboard('{ArrowRight}')
    await expect(document.activeElement).toBe(actions)
    await userEvent.keyboard('{ArrowRight}')
    await expect(document.activeElement).toBe(selectAll)
    await userEvent.keyboard('{End}')
    await expect(document.activeElement).toBe(actions)
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(() => expect(list.matches(':popover-open')).toBe(true))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(list.matches(':popover-open')).toBe(false))
    await expect(document.activeElement).toBe(actions)
    // Actions, used last, is the one Tab stop
    await expect([selectAll, cancel, actions].map(control => control.tabIndex)).toEqual([-1, -1, 0])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvasElement.querySelector('#keyboard-panel [role="toolbar"]').dataset.shown).toBe('false'))
  }
}

export const CancelHandsTheFocusBack = {
  render: () => showcase(section({
    title: 'Cancel hands the focus back',
    description: 'Cancel ends select mode: the checkboxes and the panel go, the rows\' buttons come back, and the ' +
      'status region says "Selection cancelled.". Cancel held the focus, so the focus goes to the count bar\'s ' +
      'Select (returnFocusId) rather than being lost on the page.'
  }, examples(example('Downloads · 2 of 5', listArea({ prefix: 'cancel' }))))),
  play: async ({ canvasElement }) => {
    const cancel = canvasElement.querySelector('#cancel-panel-cancel')
    cancel.focus()
    await userEvent.click(cancel)
    await waitFor(() => expect(canvasElement.querySelector('#cancel-panel [role="toolbar"]').dataset.shown).toBe('false'))
    await expect(document.activeElement).toBe(canvasElement.querySelector('#cancel-count-button'))
    await expect(document.activeElement.textContent.trim()).toBe('Select')
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'The panel on a dark page. Its colours are theme tokens, so the edge, the hard shadow and the ' +
      `primary Actions button follow the appearance. ${TRY_IT}`
  }, group('States', states('dark'))))
}
