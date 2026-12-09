import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { MenuController } from './menu_controller.js'

export default { title: 'Common/Menu', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const moreActions = { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: icon('more') } }
const item = (label, name, options = {}) => ({ ...options, slots: { default: label, ...(name && { leadingVisual: icon(name) }), ...options.slots } })

// The sheet's blocks and the screens' menus, as groups of items.
const ROW_ACTIONS = [
  { slots: { items: [item('Open in Documents', 'file'), item('Open the link', 'external')] } },
  { slots: { items: [item('Send again', 'retry'), item('Remove from the list…', 'trash', { variant: 'danger' })] } }
]
const HEADER_ACTIONS = [
  { slots: { items: [item('Send all failed again', 'retry'), item('Pause all', 'pause'), item('Open the folder on reMarkable', 'folder')] } },
  { slots: { items: [item('Clear the finished downloads…', 'x', { variant: 'danger' }), item('Delete every download for good…', 'trash', { variant: 'danger' })] } }
]
const WITH_DESCRIPTIONS = [
  {
    slots: {
      items: [
        item('Open in Documents', 'file', { slots: { description: 'Opens the preview first' } }),
        item('Move to a folder…', 'folder-move', { slots: { description: 'Keeps it in the same place on reMarkable' } }),
        item('Send all 3 failed', 'retry', { inactive: true, slots: { description: 'Select them in the list first' } })
      ]
    }
  }
]
const BATCH_ACTIONS = [
  { slots: { items: [item('Send again', 'retry'), item('Move to a folder…', 'folder-move'), item('Pause', 'pause')] } },
  { slots: { items: [item('Remove 3 from the list…', 'trash', { variant: 'danger' })] } }
]

/** Choices of a story's menu: a group's title and kind, and its choices as [key, label, count]. */
const SORT = [{ selection: 'single', choices: [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['title', 'Title, A to Z']] }]
const FILTERS = [
  { title: 'State', selection: 'multiple', choices: [['failed', 'Failed', '1'], ['running', 'In progress', '4'], ['done', 'Downloaded', '1,180']] },
  { title: 'Source', selection: 'multiple', choices: [['arxiv', 'arxiv.org', '312'], ['web', 'Web pages', '868']] },
  { title: 'When', selection: 'single', choices: [['any', 'Any time'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']] }
]

/**
 * A menu of choices that keeps them, as a view does: a click on a choice changes the story's selection and renders
 * the menu again, which stays open for several choices and closes for one.
 *
 * @param {object} options
 * @param {{ title?: string, selection: string, choices: string[][] }[]} options.groups
 * @param {string[]} options.selected the chosen choices, as "<group index>:<key>"
 * @param {(selected: Set<string>) => object} options.trigger the Menu's trigger slots, from the selection
 * @param {string} [options.align]
 * @returns {HTMLDivElement}
 */
const choiceMenu = ({ groups, selected, trigger, align = 'start' }) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const state = new Set(selected)
  const draw = () => render(MenuController.render({
    values: { align },
    slots: {
      ...trigger(state),
      groups: groups.map(({ title, selection, choices }, index) => ({
        values: { selectionVariant: selection },
        slots: {
          title,
          items: choices.map(([key, label, count]) => ({
            values: { selected: state.has(`${index}:${key}`) },
            data: { choice: `${index}:${key}` },
            slots: { default: label, ...(count && { trailingText: count }) }
          }))
        }
      }))
    }
  }), container)
  container.addEventListener('click', event => {
    const choice = event.target.closest('[data-choice]')?.dataset.choice
    if (!choice) return
    const [index] = choice.split(':')
    if (groups[index].selection === 'single') [...state].filter(key => key.startsWith(`${index}:`)).forEach(key => state.delete(key))
    if (state.has(choice)) state.delete(choice)
    else state.add(choice)
    draw()
  })
  draw()
  return container
}

const sortMenu = () => choiceMenu({
  groups: SORT,
  selected: ['0:newest'],
  trigger: state => {
    const [, label] = SORT[0].choices.find(([key]) => state.has(`0:${key}`))
    return { button: { size: 'small', slots: { default: `Sort: ${label.toLowerCase()}` } } }
  }
})
const filterMenu = (align = 'start') => choiceMenu({
  groups: FILTERS,
  selected: ['0:failed', '2:any'],
  align,
  trigger: state => ({
    button: {
      size: 'small',
      // the When group always has a choice; the count is of the filters that narrow the list
      values: { count: [...state].filter(key => key !== '2:any').length },
      slots: { default: 'Filter', leadingVisual: icon('filter') }
    }
  })
})
const actionsMenu = () => MenuController.render({ slots: { button: { size: 'small', slots: { default: 'Actions' } }, groups: ROW_ACTIONS } })
const rowMenu = (groups = ROW_ACTIONS) => MenuController.render({ values: { align: 'end' }, slots: { iconButton: moreActions, groups } })

// Room under a trigger for its open menu, so it covers no other example.
const roomBelow = content => html`<div class="tw:pb-72">${content}</div>`

/** Opens the first menu of the story as a click does, so the preview and the accessibility check show it open. */
const openFirstMenu = async ({ canvasElement }) => {
  await userEvent.click(canvasElement.querySelector('[popovertarget]'))
  await waitFor(() => expect(canvasElement.querySelector('[role="menu"]').matches(':popover-open')).toBe(true))
}

const CLICK_TO_OPEN = 'Click a trigger, or Tab to it and press Down, to open its menu; one menu is open at a time.'

const kinds = () => examples(
  example('Actions', roomBelow(actionsMenu())),
  example('One choice', roomBelow(sortMenu())),
  example('Several choices · filters', roomBelow(filterMenu())))

export const Overview = {
  render: () => showcase(section({
    title: 'Menu',
    description: 'A list of actions or choices that opens from a button or an icon button, in the top layer, so no ' +
      'list or popup clips it. The actions menu shows open. ' + CLICK_TO_OPEN
  }, appearances(() => group('Kinds', kinds())))),
  play: openFirstMenu
}

// `open` is the popover's own state, which the menu sets when it opens and closes: not a setting to try.
export const Playground = playground(MenuController, {
  args: { slots: { iconButton: moreActions, groups: ROW_ACTIONS } },
  argTypes: { open: { table: { disable: true } } }
})

export const Actions = {
  render: () => showcase(section({
    title: 'Actions',
    description: 'Each item runs an action and closes the menu, giving focus back to the trigger. Groups are ' +
      'parted by a divider; danger items come last, after one, and end with an ellipsis when they ask first.'
  }, appearances(() => examples(
    example('From a button', roomBelow(actionsMenu())),
    example('From an icon button · align end', roomBelow(rowMenu())))))),
  play: openFirstMenu
}

export const OneChoice = {
  render: () => showcase(section({
    title: 'One choice',
    description: 'A check marks the chosen item; choosing another closes the menu, and the trigger says what is ' +
      'chosen.'
  }, appearances(() => examples(example('Sort', roomBelow(sortMenu())))))),
  play: openFirstMenu
}

export const SeveralChoices = {
  render: () => showcase(section({
    title: 'Several choices · filters',
    description: 'Titled groups of checkboxes, with counts at the right, then one choice. Ticking a box leaves the ' +
      'menu open, so several filters can be ticked in a row; the trigger counts them.'
  }, appearances(() => examples(example('Filter', roomBelow(filterMenu())))))),
  play: openFirstMenu
}

export const WithDescriptions = {
  render: () => showcase(section({
    title: 'With descriptions',
    description: 'A second line under the label says more. An inactive item stays reachable with the arrows and ' +
      'says why in its description.'
  }, appearances(() => examples(example('Descriptions · one inactive', roomBelow(MenuController.render({
    slots: { button: { size: 'small', slots: { default: 'Open' } }, groups: WITH_DESCRIPTIONS }
  }))))))),
  play: openFirstMenu
}

// Plain markup stands in for ListItem (#56), which will place the Menu as its trailingMenu, as here.
const listRow = (title, meta) => html`
  <li class="tw:relative tw:flex tw:items-center tw:gap-3 tw:px-3 tw:py-2 tw:border-b tw:border-line">
    <button type="button" class="tw:absolute tw:inset-0 tw:bg-transparent tw:border-0 tw:cursor-pointer" aria-label=${title}></button>
    <span class="tw:flex tw:flex-col tw:min-w-0 tw:flex-1">
      <span class="tw:truncate tw:text-sm tw:font-semibold">${title}</span>
      <span class="tw:text-xs tw:text-ink-muted">${meta}</span>
    </span>
    <span class="tw:relative tw:flex">${rowMenu()}</span>
  </li>`

export const RowMenu = {
  render: () => showcase(section({
    title: 'Row menu',
    description: 'More actions at the end of each row of a list opens the row\'s menu, lined up with its right ' +
      'edge. The list scrolls inside a small box, and the menu still shows whole.'
  }, html`
    <div class="tw:w-full tw:max-w-[480px] tw:h-40 tw:overflow-auto tw:bg-surface tw:border tw:border-edge">
      <ul class="tw:m-0 tw:p-0 tw:list-none">
        ${listRow('Attention is all you need', 'arxiv.org · Downloaded')}
        ${listRow('The annotated transformer', 'Web page · Failed')}
        ${listRow('Scaling laws for neural language models', 'arxiv.org · In progress')}
        ${listRow('On the dangers of stochastic parrots', 'Web page · Downloaded')}
      </ul>
    </div>
    <div class="tw:h-64"></div>`)),
  play: openFirstMenu
}

export const HeaderMenu = {
  render: () => showcase(section({
    title: 'Header menu',
    description: 'The list header\'s menu: everyday actions first, then, after a divider, the danger ones that ask ' +
      'first.'
  }, html`
    <div class="tw:flex tw:items-center tw:justify-between tw:w-full tw:max-w-[480px] tw:px-3 tw:py-2 tw:bg-surface tw:border tw:border-edge">
      <h3 class="tw:m-0 tw:text-sm tw:font-semibold">Downloads</h3>
      ${rowMenu(HEADER_ACTIONS)}
    </div>
    <div class="tw:h-72"></div>`)),
  play: openFirstMenu
}

export const FilterMenu = {
  render: () => showcase(section({
    title: 'Filter menu',
    description: 'The list\'s filters, at the right of its toolbar, so the menu lines up with the trigger\'s right ' +
      'edge.'
  }, html`
    <div class="tw:flex tw:items-center tw:justify-end tw:gap-2 tw:w-full tw:max-w-[480px] tw:px-3 tw:py-2 tw:bg-surface tw:border tw:border-edge">
      ${sortMenu()}${filterMenu('end')}
    </div>
    <div class="tw:h-96"></div>`)),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelectorAll('[popovertarget]')[1])
    await waitFor(() => expect(canvasElement.querySelectorAll('[role="menu"]')[1].matches(':popover-open')).toBe(true))
  }
}

export const BatchActions = {
  render: () => showcase(section({
    title: 'Batch actions',
    description: 'The selection panel sits at the bottom of the list, with no room below: the menu opens above its ' +
      'trigger.'
  }, html`
    <div class="tw:flex tw:min-h-[calc(100vh-180px)] tw:flex-col tw:justify-end">
      <div class="tw:flex tw:items-center tw:justify-between tw:w-full tw:max-w-[480px] tw:px-3 tw:py-2 tw:bg-ink tw:text-on-ink">
        <span class="tw:text-sm tw:font-semibold">3 selected</span>
        ${MenuController.render({ values: { align: 'end' }, slots: { button: { size: 'small', slots: { default: 'Actions' } }, groups: BATCH_ACTIONS } })}
      </div>
    </div>`)),
  play: openFirstMenu
}

export const InsideAClippingContainer = {
  render: () => showcase(section({
    title: 'Inside a clipping container',
    description: 'The trigger sits in a small box that hides what overflows, like the popup or a scrolling list. ' +
      'The menu opens in the top layer, so it shows whole.'
  }, html`
    <div class="tw:flex tw:items-start tw:justify-end tw:w-60 tw:h-14 tw:p-2 tw:overflow-hidden tw:bg-surface tw:border tw:border-edge">
      ${rowMenu()}
    </div>
    <div class="tw:h-64"></div>`)),
  play: openFirstMenu
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Down or Up on the trigger opens the menu on its first or last item; the arrows move and wrap, ' +
      'Home and End go to the ends, a letter goes to the next item starting with it, Enter or Space chooses, ' +
      'Escape closes and gives focus back to the trigger, Tab closes and moves on.'
  }, examples(example('Row menu', roomBelow(rowMenu()))))),
  play: async ({ canvasElement }) => {
    const trigger = canvasElement.querySelector('[popovertarget]')
    const list = canvasElement.querySelector('[role="menu"]')
    const focusedLabel = () => document.getElementById(`${document.activeElement.id}-label`)?.textContent
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(focusedLabel()).toBe('Open in Documents'))
    await userEvent.keyboard('{ArrowUp}')
    await expect(focusedLabel()).toBe('Remove from the list…')
    await userEvent.keyboard('{ArrowDown}')
    await expect(focusedLabel()).toBe('Open in Documents')
    await userEvent.keyboard('s')
    await expect(focusedLabel()).toBe('Send again')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(list.matches(':popover-open')).toBe(false))
    await expect(document.activeElement).toBe(trigger)
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every kind of menu on a dark page. Colours are theme tokens, so the menu follows the ' +
      'appearance. The actions menu shows open.'
  }, group('Kinds', kinds()), group('With descriptions', examples(example('Descriptions · one inactive', roomBelow(MenuController.render({
    slots: { button: { size: 'small', slots: { default: 'Open' } }, groups: WITH_DESCRIPTIONS }
  }))))))),
  play: openFirstMenu
}
