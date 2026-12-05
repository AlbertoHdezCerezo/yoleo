import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import Button from './button_controller.js'
import Checkbox from './checkbox_controller.js'
import SelectionPanel from './selection_panel_controller.js'

export default { title: 'Common/SelectionPanel', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const item = (label, name, options = {}) => ({ ...options, slots: { default: label, leadingVisual: icon(name) } })

// The batch operations of the screens: Dp12 for downloads, the Manager's Documents for documents.
const DOWNLOAD_ACTIONS = [
  { slots: { items: [item('Pause', 'pause'), item('Resume', 'play'), item('Cancel', 'x')] } },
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

const LABELS = { label: 'Selection', clearLabel: 'Clear', actionsLabel: 'Actions' }

/**
 * A sample list area that keeps its selection, as a view does: ticking a row,
 * select all and Clear change it, and the area renders again with the panel
 * floating over the rows. The rows scroll under the panel and keep room below
 * them while anything is selected.
 *
 * @param {object} options
 * @param {string} options.prefix makes the area's ids unique on the page
 * @param {string[]} [options.selected] the keys of the rows selected at first
 * @param {string[][]} [options.rows]
 * @param {string} [options.heading]
 * @param {string} [options.selectAllLabel]
 * @param {object[]} [options.groups] the Actions menu's groups
 * @param {string} [options.size] the area's height classes
 * @returns {HTMLDivElement}
 */
const listArea = ({
  prefix,
  selected = ['attention', 'scaling'],
  rows = DOWNLOADS,
  heading = 'Downloads',
  selectAllLabel = 'Select all downloads',
  groups = DOWNLOAD_ACTIONS,
  size = 'tw:h-80'
}) => {
  const container = document.createElement('div')
  // A width of its own: an example shrinks to its content. Half the window when light and dark sit side by side.
  container.className = 'tw:w-[min(480px,calc(100vw-3rem))] tw:md:w-[min(480px,calc(50vw-5rem))]'
  const state = new Set(selected)
  // Plain markup stands in for List (#56): the view will give it tw:pb-18 while selecting, as here.
  const draw = () => render(html`
    <div class="tw:relative tw:flex tw:flex-col ${size} tw:overflow-hidden tw:bg-surface tw:border tw:border-edge">
      <div class="tw:flex tw:items-center tw:justify-between tw:px-3 tw:py-2 tw:border-b tw:border-line">
        <h3 class="tw:m-0 tw:text-sm tw:font-semibold">${heading}</h3>
        ${Button.render({ id: `${prefix}-select`, variant: 'invisible', size: 'small', slots: { default: 'Select' } })}
      </div>
      <ul class="tw:m-0 tw:p-0 tw:list-none tw:flex-1 tw:overflow-auto ${state.size > 0 ? 'tw:pb-18' : ''}">
        ${rows.map(([key, title, meta]) => html`
          <li class="tw:flex tw:items-center tw:gap-3 tw:px-3 tw:py-2 tw:border-b tw:border-line">
            ${Checkbox.render({ labelVisuallyHidden: true, data: { row: key }, values: { checked: state.has(key) }, slots: { default: `Select ${title}` } })}
            <span class="tw:flex tw:flex-col tw:min-w-0">
              <span class="tw:truncate tw:text-sm tw:font-semibold">${title}</span>
              <span class="tw:text-xs tw:text-ink-muted">${meta}</span>
            </span>
          </li>`)}
      </ul>
      ${SelectionPanel.render({
        id: `${prefix}-panel`,
        values: {
          ...LABELS,
          count: state.size,
          total: rows.length,
          countLabel: `${state.size} selected`,
          selectAllLabel,
          returnFocusId: `${prefix}-select`
        },
        slots: { menu: { slots: { groups } } }
      })}
    </div>`, container)
  container.addEventListener('change', event => {
    const key = event.target.closest('[data-row]')?.dataset.row
    if (!key) return
    if (state.has(key)) state.delete(key)
    else state.add(key)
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
  example('Some selected · the dash', listArea({ prefix: `${appearance}-some` })),
  example('All selected · ticked', listArea({ prefix: `${appearance}-all`, selected: ALL })))

const TRY_IT = 'Tick rows, select all or Clear: the sample view keeps the selection and renders the panel again.'

export const Overview = {
  render: () => showcase(section({
    title: 'SelectionPanel',
    description: 'Floats at the bottom centre of a list while anything in it is selected: select all (a dash while ' +
      'only some rows are), the count, Clear, and Actions, which opens a menu of the list\'s batch operations ' +
      `upwards. The light column's last example shows its menu open. ${TRY_IT}`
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

export const Playground = playground(SelectionPanel, {
  args: {
    ...LABELS,
    count: 2,
    total: 5,
    countLabel: '2 selected',
    selectAllLabel: 'Select all downloads',
    returnFocusId: 'playground-select',
    slots: { menu: { slots: { groups: DOWNLOAD_ACTIONS } } }
  },
  // the layer is absolute: it needs a list area to sit at the bottom of
  frame: component => html`
    <div class="tw:relative tw:w-full tw:max-w-[480px] tw:h-48 tw:bg-surface tw:border tw:border-edge">
      <div class="tw:flex tw:justify-end tw:px-3 tw:py-2">
        ${Button.render({ id: 'playground-select', variant: 'invisible', size: 'small', slots: { default: 'Select' } })}
      </div>
      ${component}
    </div>`
})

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
    description: 'Every row: select all is ticked. Unticking it, or Clear, deselects everything and hides the panel.'
  }, appearances(appearance => examples(example('5 of 5 · ticked', listArea({ prefix: `${appearance}-all`, selected: ALL }))))))
}

export const MenuOpen = {
  render: () => showcase(section({
    title: 'Menu open',
    description: 'Actions opens the batch operations above the panel, lined up with its right edge, as on Dp12. The ' +
      'danger item comes last, after a divider, and ends with an ellipsis: the view asks before it runs.'
  }, html`
    <div class="tw:flex tw:min-h-[calc(100vh-180px)] tw:flex-col tw:justify-end">
      ${examples(example('Downloads · Pause, Resume, Cancel, Send again, Remove from the list', listArea({ prefix: 'menu' })))}
    </div>`)),
  // at the bottom of the window, as in the popup, the menu opens above the panel
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('#menu-panel-actions-trigger'))
    await waitFor(() => expect(canvasElement.querySelector('#menu-panel-actions-list').matches(':popover-open')).toBe(true))
  }
}

export const InTheDocumentsList = {
  render: () => showcase(section({
    title: 'In the Documents list',
    description: 'The Manager\'s documents, as on the sheet: the rows scroll under the floating panel, and keep room ' +
      'below the last one while anything is selected, so no row stays covered.'
  }, appearances(appearance => examples(example('Documents · 3 of 5', listArea({
    prefix: `${appearance}-documents`,
    rows: DOCUMENTS,
    selected: ['report', 'thesis', 'manual'],
    heading: 'Documents',
    selectAllLabel: 'Select all documents',
    groups: DOCUMENT_ACTIONS,
    size: 'tw:h-64'
  }))))))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'One Tab stop, a toolbar: Left and Right move between select all, Clear and Actions and wrap, Home ' +
      'and End go to the ends, and Tab comes back to the control used last. Down or Up on Actions opens the menu, ' +
      'whose arrows are its own; Escape closes it and gives focus back to Actions.'
  }, examples(example('Downloads · 2 of 5', listArea({ prefix: 'keyboard' }))))),
  play: async ({ canvasElement }) => {
    const selectAll = canvasElement.querySelector('#keyboard-panel-select-all input')
    const clear = canvasElement.querySelector('#keyboard-panel-clear')
    const actions = canvasElement.querySelector('#keyboard-panel-actions-trigger')
    const list = canvasElement.querySelector('#keyboard-panel-actions-list')
    selectAll.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(document.activeElement).toBe(clear)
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
    await expect([selectAll, clear, actions].map(control => control.tabIndex)).toEqual([-1, -1, 0])
  }
}

export const ClearHandsTheFocusBack = {
  render: () => showcase(section({
    title: 'Clear hands the focus back',
    description: 'Clear deselects every row and the panel hides. It held the focus, so the focus goes to the ' +
      'header\'s Select button (returnFocusId) rather than being lost on the page.'
  }, examples(example('Downloads · 2 of 5', listArea({ prefix: 'clear' }))))),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('#clear-panel-clear'))
    await waitFor(() => expect(canvasElement.querySelector('#clear-panel [role="toolbar"]').dataset.shown).toBe('false'))
    await expect(document.activeElement).toBe(canvasElement.querySelector('#clear-select'))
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
