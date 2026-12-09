import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { TreeController } from './tree_controller.js'

// An item's accessible name is its label only (aria-labelledby), as the APG tree view asks: an open item's content
// also holds its children's rows, which axe's label-content-name-mismatch reads as a name that leaves out its text.
// The rule still checks everything else: only open items are left out.
const OPEN_ITEMS_NAMED_BY_LABEL = { id: 'label-content-name-mismatch', selector: '*:not([role="treeitem"][aria-expanded="true"])' }

export default {
  title: 'Common/Tree',
  parameters: { layout: 'fullscreen', a11y: { config: { rules: [OPEN_ITEMS_NAMED_BY_LABEL] } } }
}

const FOLDER = { values: { name: 'folder' } }
const LOADING_TEXT = 'Loading folders'
const LOAD_DELAY = 1000

/**
 * A folder of a story's picker: its children, when they are known, or the children it gets once loaded, after a
 * second (`later`), or a failure the first time it is loaded (`failsOnce`).
 *
 * @typedef {{ key: string, name: string, children?: Folder[], later?: Folder[], failsOnce?: string,
 *   expanded?: boolean, loading?: boolean, error?: string }} Folder
 */

/** @returns {Folder[]} the sheet's folders: My files › YoLeo › Papers chosen, Books and Work closed */
const sheetFolders = () => [
  {
    key: 'root',
    name: 'My files',
    expanded: true,
    children: [
      { key: 'books', name: 'Books', later: [{ key: 'novels', name: 'Novels' }, { key: 'poetry', name: 'Poetry' }] },
      {
        key: 'yoleo',
        name: 'YoLeo',
        expanded: true,
        children: [{ key: 'papers', name: 'Papers' }, { key: 'articles', name: 'Articles' }]
      }
    ]
  },
  { key: 'work', name: 'Work', later: [{ key: 'reports', name: 'Reports' }, { key: 'meetings', name: 'Meetings' }] }
]

/** @returns {Folder[]} the sheet's folders, with one level loading and one that failed */
const overviewFolders = () => {
  const [root, work] = sheetFolders()
  root.children.push(
    { key: 'reading', name: 'Reading list', expanded: true, loading: true, later: [{ key: 'week', name: 'This week' }] },
    { key: 'archive', name: 'Archive', expanded: true, error: 'Archive could not be read. Close it and open it again to retry.', later: [{ key: '2025', name: '2025' }] }
  )
  return [root, work]
}

/**
 * @param {Folder[]} folders
 * @param {string} key
 * @returns {Folder | undefined} the folder of that key, at any level
 */
const findFolder = (folders, key) => folders.reduce((found, folder) =>
  found ?? (folder.key === key ? folder : findFolder(folder.children ?? [], key)), undefined)

/**
 * A TreeItem's options for a folder and its loaded children.
 *
 * @param {string} prefix makes each id unique in the page
 * @param {Folder} folder
 * @param {string} selected the chosen folder's key
 */
const itemOptions = (prefix, folder, selected) => ({
  id: `${prefix}-${folder.key}`,
  values: {
    hasChildren: Boolean(folder.children || folder.later || folder.failsOnce),
    expanded: Boolean(folder.expanded),
    loading: Boolean(folder.loading),
    selected: folder.key === selected
  },
  slots: {
    default: folder.name,
    icon: FOLDER,
    ...(folder.children && { items: folder.children.map(child => itemOptions(prefix, child, selected)) }),
    ...(folder.error && { error: folder.error })
  }
})

/**
 * A folder picker with the view stood in for: it chooses the folder the tree reports, keeps each folder open or
 * closed, and loads a folder's children a second after it is first opened (the second time, after a failure).
 *
 * @param {{ id: string, folders: Folder[], selected?: string, label?: string, width?: string }} options
 * @returns {HTMLDivElement}
 */
const folderPicker = ({ id, folders, selected = 'papers', label = 'Folder on your reMarkable', width = 'tw:w-72' }) => {
  const container = document.createElement('div')
  container.className = `tw:flex tw:max-w-full tw:flex-col tw:gap-2 ${width}`
  const state = { folders, selected }
  const folderOf = event => findFolder(state.folders, event.detail.id.slice(id.length + 1))

  const draw = () => render(html`
    <span id=${`${id}-label`} class="tw:text-sm tw:font-semibold">${label}</span>
    ${TreeController.render({
      values: { loadingText: LOADING_TEXT },
      aria: { labelledby: `${id}-label` },
      slots: { items: state.folders.map(folder => itemOptions(id, folder, state.selected)) }
    })}`, container)

  const load = (folder) => {
    folder.loading = true
    folder.error = undefined
    draw()
    setTimeout(() => {
      folder.loading = false
      if (folder.failsOnce) {
        folder.error = folder.failsOnce
        folder.failsOnce = undefined
      } else {
        folder.children = folder.later
      }
      draw()
    }, LOAD_DELAY)
  }

  container.addEventListener('yo-common--tree-item:select', event => {
    state.selected = folderOf(event).key
    draw()
  })
  container.addEventListener('yo-common--tree-item:expand', event => {
    const folder = folderOf(event)
    folder.expanded = true
    if (!folder.children && !folder.loading) load(folder)
    else draw()
  })
  container.addEventListener('yo-common--tree-item:collapse', event => {
    folderOf(event).expanded = false
    draw()
  })

  draw()
  return container
}

/** @returns {Folder[]} five levels deep, with names too long for the width */
const deepFolders = () => [{
  key: 'root',
  name: 'My files',
  expanded: true,
  children: [{
    key: 'research',
    name: 'Research projects and reading notes from the last three years',
    expanded: true,
    children: [{
      key: 'ml',
      name: 'Machine learning',
      expanded: true,
      children: [{
        key: 'transformers',
        name: 'Transformers and attention mechanisms',
        expanded: true,
        children: [{ key: 'papers', name: 'Attention Is All You Need and the papers that followed it' }, { key: 'slides', name: 'Slides' }]
      }]
    }]
  }, { key: 'books', name: 'Books', later: [{ key: 'novels', name: 'Novels' }] }]
}]

/** @returns {Folder[]} the sheet's folders with YoLeo open and its folders still loading */
const loadingAtRest = () => {
  const folders = sheetFolders()
  Object.assign(folders[0].children[1], { children: undefined, loading: true, later: [] })
  return folders
}

/** @returns {Folder[]} My files with Shared open and its folders failed to load */
const failedAtRest = () => [{
  key: 'root',
  name: 'My files',
  expanded: true,
  children: [
    { key: 'papers', name: 'Papers' },
    { key: 'shared', name: 'Shared', expanded: true, error: 'Shared could not be read. Close it and open it again to retry.', later: [{ key: 'team', name: 'Team notes' }] }
  ]
}]

const treeIn = canvasElement => canvasElement.querySelector('[role="tree"]')
const itemNamed = (canvasElement, name) => [...canvasElement.querySelectorAll('[role="treeitem"]')]
  .find(item => item.querySelector(`#${item.id}-label`)?.textContent === name)
const chevronOf = item => item.querySelector(':scope > [data-controller="yo-common--tree-item-row"] > span > svg')

export const Overview = {
  render: () => showcase(section({
    title: 'Tree',
    description: 'Nested items that open and close, one of them chosen: the folder picker of Move, a site\'s folder ' +
      'and a new download\'s folder. Children load when an item is first opened; a row says so, or says it failed.'
  }, appearances(appearance => folderPicker({ id: `overview-${appearance}`, folders: overviewFolders() }))))
}

export const Playground = playground(TreeController, {
  args: {
    loadingText: LOADING_TEXT,
    aria: { label: 'Folders on your reMarkable' },
    slots: { items: overviewFolders().map(folder => itemOptions('playground', folder, 'papers')) }
  },
  argTypes: { announcement: { table: { disable: true } } },
  frame: tree => html`<div class="tw:w-72 tw:max-w-full">${tree}</div>`
})

export const FolderPicker = {
  name: 'The sheet\'s folder picker',
  render: () => showcase(section({
    title: 'The sheet\'s folder picker',
    description: 'My files open, YoLeo open with Papers chosen, Books and Work closed. Click a name to choose it, a ' +
      'chevron to open or close; Books and Work load their folders a second after they are first opened.'
  }, examples(
    example('Named by the field\'s label · the chosen folder is focused', folderPicker({ id: 'sheet', folders: sheetFolders() }))
  ))),
  play: async ({ canvasElement }) => {
    itemNamed(canvasElement, 'Papers').focus()
    await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(itemNamed(canvasElement, 'Papers')))
  }
}

export const NestedDeep = {
  // The open tooltip's bubble sits inside the hovered treeitem: axe reads its words as visible text left out of the
  // item's name, though the bubble is hidden from screen readers and repeats that name exactly.
  parameters: { a11y: { config: { rules: [{ id: 'label-content-name-mismatch', enabled: false }] } } },
  render: () => showcase(section({
    title: 'Nested deep',
    description: 'Five levels, 24px further in each. Long names are cut with an ellipsis on one line; hovering one, or ' +
      'moving to it with the keyboard, shows it in full in a tooltip. Screen readers read it in full anyway.'
  }, examples(example('Five levels · 256px wide · the chosen name hovered', folderPicker({ id: 'deep', folders: deepFolders(), width: 'tw:w-64' }))))),
  play: async ({ canvasElement }) => {
    const name = itemNamed(canvasElement, 'Attention Is All You Need and the papers that followed it').querySelector('[data-yo-common--tree-item-row-target="label"]')
    await waitFor(() => expect(name.closest('[data-controller="yo-common--tooltip"]')).toBeTruthy())
    await userEvent.hover(name)
    await waitFor(() => expect(canvasElement.querySelector('[role="tooltip"]:popover-open')).toBeTruthy())
  }
}

export const LoadingChildren = {
  render: () => showcase(section({
    title: 'Loading children',
    description: 'Opening a folder whose children are not loaded yet shows a spinner row with the loading text, said ' +
      'in the tree\'s live region; a second later the children replace it. The rest of the tree keeps working meanwhile.'
  }, examples(
    example('Books opens and loads', folderPicker({ id: 'loading', folders: sheetFolders() })),
    example('At rest · YoLeo loading', folderPicker({ id: 'loading-rest', folders: loadingAtRest() }))
  ))),
  play: async ({ canvasElement }) => {
    const books = itemNamed(canvasElement, 'Books')
    await userEvent.click(chevronOf(books))
    await waitFor(() => expect(books.querySelector('[role="group"]').getAttribute('aria-busy')).toBe('true'))
    await waitFor(() => expect(itemNamed(canvasElement, 'Novels')).toBeTruthy(), { timeout: 3000 })
    await expect(books.querySelector('[aria-busy]')).toBeNull()
  }
}

export const FailedToLoad = {
  render: () => showcase(section({
    title: 'Failed to load',
    description: 'When loading the children fails, a row with the no-access icon says so in the caller\'s words, and the ' +
      'live region says it too. Closing and opening the folder again is the retry: here it works the second time.'
  }, examples(example('Shared fails once, then loads', folderPicker({
    id: 'failed',
    folders: [{
      key: 'root',
      name: 'My files',
      expanded: true,
      children: [
        { key: 'papers', name: 'Papers' },
        { key: 'shared', name: 'Shared', failsOnce: 'Shared could not be read. Close it and open it again to retry.', later: [{ key: 'team', name: 'Team notes' }] }
      ]
    }]
  })),
  example('At rest · Shared failed', folderPicker({ id: 'failed-rest', folders: failedAtRest() }))))),
  play: async ({ canvasElement }) => {
    const shared = itemNamed(canvasElement, 'Shared')
    await userEvent.click(chevronOf(shared))
    await waitFor(() => expect(shared.textContent).toContain('could not be read'), { timeout: 3000 })
    await userEvent.click(chevronOf(shared))
    await userEvent.click(chevronOf(shared))
    await waitFor(() => expect(itemNamed(canvasElement, 'Team notes')).toBeTruthy(), { timeout: 3000 })
  }
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'One Tab stop. Down and Up move between visible items; Right opens a folder, then goes into it; Left ' +
      'closes it, then goes up; Home and End go to the first and last; typing a name jumps to it; Enter chooses.'
  }, examples(example('Walked through by the play function', folderPicker({ id: 'keyboard', folders: sheetFolders(), selected: '' }))))),
  play: async ({ canvasElement }) => {
    const document = canvasElement.ownerDocument
    const focused = () => document.activeElement
    const named = name => itemNamed(canvasElement, name)

    await userEvent.tab()
    await expect(focused()).toBe(named('My files'))
    await userEvent.keyboard('{ArrowDown}')
    await expect(focused()).toBe(named('Books'))
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(named('Books').getAttribute('aria-expanded')).toBe('true'))
    await expect(focused()).toBe(named('Books'))
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => expect(named('Books').getAttribute('aria-expanded')).toBe('false'))
    await userEvent.keyboard('{ArrowLeft}')
    await expect(focused()).toBe(named('My files'))
    await userEvent.keyboard('{End}')
    await expect(focused()).toBe(named('Work'))
    await userEvent.keyboard('{Home}')
    await expect(focused()).toBe(named('My files'))
    await userEvent.keyboard('pa')
    await expect(focused()).toBe(named('Papers'))
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(named('Papers').getAttribute('aria-selected')).toBe('true'))
    await expect(treeIn(canvasElement).querySelectorAll('[tabindex="0"]')).toHaveLength(1)
  }
}

// Plain markup stands in for Dialog (#77), which is not on main yet.
export const InsideADialog = {
  render: () => showcase(section({
    title: 'Inside a dialog',
    description: 'Move to a folder (Op13): the picker fills the dialog\'s body under its question, named by its field ' +
      'label; "Move here" moves the document to the chosen folder.'
  }, examples(example('Move to a folder · Op13', html`
    <div role="dialog" aria-labelledby="dialog-title" class="tw:flex tw:w-80 tw:max-w-full tw:flex-col tw:gap-4 tw:border tw:border-edge tw:bg-surface tw:p-5 tw:shadow-hard">
      <h3 id="dialog-title" class="tw:m-0 tw:text-base tw:font-semibold">Move “Attention Is All You Need” to…</h3>
      ${folderPicker({ id: 'dialog', folders: sheetFolders(), label: 'Folder on your reMarkable', width: 'tw:w-full' })}
      <div class="tw:flex tw:justify-end tw:gap-2">
        ${ButtonController.render({ slots: { default: 'Cancel' } })}
        ${ButtonController.render({ variant: 'primary', slots: { default: 'Move here' } })}
      </div>
    </div>`))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'The same tree on a dark page: the chosen row is filled with the ink colour, which is light here, and ' +
      'the colours of the loading and error rows come from the theme.'
  }, examples(example('Chosen, open, closed, loading and failed', folderPicker({ id: 'dark', folders: overviewFolders() })))))
}
