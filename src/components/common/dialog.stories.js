import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { DialogController } from './dialog_controller.js'
import { IconController } from './icon_controller.js'
import { ProgressBarController } from './progress_bar_controller.js'
import { TextController } from './text_controller.js'
import { TreeController } from './tree_controller.js'

// Tree's exception, for the folder pickers (see tree.stories.js): an open item is named by its label only, as the APG
// tree view asks, which axe's label-content-name-mismatch reads as a name that leaves out its children's text.
const OPEN_ITEMS_NAMED_BY_LABEL = { id: 'label-content-name-mismatch', selector: '*:not([role="treeitem"][aria-expanded="true"])' }

export default {
  title: 'Common/Dialog',
  parameters: { layout: 'fullscreen', a11y: { config: { rules: [OPEN_ITEMS_NAMED_BY_LABEL] } } }
}

// Made-up content only.
const DOCUMENT = 'Attention Is All You Need'
const SITES = ['arxiv.org', 'openreview.net', 'aclanthology.org']
const MANY_SITES = ['arxiv.org', 'openreview.net', 'aclanthology.org', 'biorxiv.org', 'medrxiv.org', 'ssrn.com',
  'jmlr.org', 'nature.com', 'science.org', 'pnas.org', 'acm.org', 'ieee.org', 'springer.com', 'elsevier.com',
  'plos.org', 'frontiersin.org', 'mdpi.com', 'hal.science', 'zenodo.org', 'semanticscholar.org']

const CANCEL = { slots: { default: 'Cancel' } }
const acting = (label) => ({ variant: 'primary', slots: { default: label } })

// Plain markup stands in for FormControl (#71) and TextInput (#67), which are not on main yet.
const nameField = (id) => html`
  <div class="tw:flex tw:flex-col tw:gap-1.5">
    <label for=${`${id}-name`} class="tw:font-ui tw:text-sm tw:font-semibold">Name</label>
    <input id=${`${id}-name`} value=${DOCUMENT}
      class="tw:h-9.5 tw:border tw:border-edge tw:bg-surface tw:px-3 tw:font-ui tw:text-sm tw:text-ink tw:focus-visible:outline-2 tw:focus-visible:outline-focus">
  </div>`

/** The folders of Move and of a batch's folder: My files › YoLeo › Papers chosen. */
const FOLDERS = [
  {
    key: 'root',
    name: 'My files',
    children: [
      { key: 'books', name: 'Books', children: [{ key: 'novels', name: 'Novels' }] },
      { key: 'yoleo', name: 'YoLeo', children: [{ key: 'papers', name: 'Papers' }, { key: 'articles', name: 'Articles' }] }
    ]
  },
  { key: 'work', name: 'Work', children: [{ key: 'reports', name: 'Reports' }] }
]
const OPEN_FOLDERS = ['root', 'yoleo']

const folderItem = (id, folder, selected) => ({
  id: `${id}-${folder.key}`,
  values: { hasChildren: Boolean(folder.children), expanded: OPEN_FOLDERS.includes(folder.key), selected: folder.key === selected },
  slots: {
    default: folder.name,
    icon: { values: { name: 'folder' } },
    ...(folder.children && { items: folder.children.map(child => folderItem(id, child, selected)) })
  }
})

// The folder picker is a Tree (#74), named by its label, as in Tree's "Inside a dialog" story.
const folderPicker = (id, selected) => html`
  <div class="tw:flex tw:flex-col tw:gap-2">
    <span id=${`${id}-folders`} class="tw:font-ui tw:text-sm tw:font-semibold">Folder on your reMarkable</span>
    ${TreeController.render({ aria: { labelledby: `${id}-folders` }, slots: { items: FOLDERS.map(folder => folderItem(`${id}-folder`, folder, selected)) } })}
  </div>`

const RESULTS = [
  { title: DOCUMENT, icon: 'check', tone: 'success', result: 'Moved to /Papers' },
  { title: 'Deep Residual Learning for Image Recognition', icon: 'alert', tone: 'danger', result: 'Not moved: the folder is full' },
  { title: 'Language Models are Few-Shot Learners', icon: 'clock', tone: 'muted', result: 'Waiting' }
]

// A batch's progress, with its per-item results, and a live region inside the dialog that announces it (R2).
const batchProgress = () => html`
  ${ProgressBarController.render({
    values: { value: 2, max: 3, label: 'Moving 3 documents', valueText: '1 moved, 1 failed, 1 to go' },
    slots: { segments: [{ variant: 'success', values: { value: 1 } }, { variant: 'danger', values: { value: 1 } }] }
  })}
  ${TextController.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', attributes: { role: 'status' }, slots: { default: '1 moved, 1 failed, 1 to go' } })}
  <ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-3 tw:p-0">
    ${RESULTS.map(({ title, icon, tone, result }) => html`
      <li class="tw:flex tw:items-start tw:gap-2">
        ${IconController.render({ classes: 'tw:mt-0.5 tw:shrink-0', values: { name: icon } })}
        <span class="tw:flex tw:min-w-0 tw:flex-col">
          ${TextController.render({ weight: 'medium', slots: { default: title } })}
          ${TextController.render({ font: 'ui', size: 'small', tone, slots: { default: result } })}
        </span>
      </li>`)}
  </ul>`

/**
 * The view stood in for: a trigger button opens the dialog by rendering it with `open: true`, footer buttons close
 * it as a view's press method would, and the dialog's `close` sets the view's value back to false. A folder picker
 * in the body chooses the folder the tree reports.
 *
 * @param {{ id: string, trigger: string, dialog: (state: { open: boolean, selected: string }) => unknown }} options
 * @returns {HTMLDivElement}
 */
const dialogView = ({ id, trigger, dialog }) => {
  const container = document.createElement('div')
  const state = { open: false, selected: 'papers' }
  const draw = () => render(html`
    ${ButtonController.render({ id: `${id}-trigger`, slots: { default: trigger } })}
    ${dialog(state)}`, container)
  const set = (changes) => {
    Object.assign(state, changes)
    draw()
  }

  container.addEventListener('click', ({ target }) => {
    if (target.closest(`#${id}-trigger`)) set({ open: true })
    else if (target.closest('dialog [data-component="common--button"]')) set({ open: false })
  })
  // The dialog's close event doesn't bubble: the view hears it while it goes down.
  container.addEventListener('close', () => set({ open: false }), { capture: true })
  container.addEventListener('yo-common--tree-item:select', ({ detail }) => set({ selected: detail.id.slice(`${id}-folder-`.length) }))

  draw()
  return container
}

const triggerIn = canvasElement => canvasElement.querySelector('[id$="-trigger"]')

// A closed dialog shows nothing, so each story opens its dialog from its trigger.
const openTheDialog = async ({ canvasElement }) => {
  await userEvent.click(triggerIn(canvasElement))
  await waitFor(() => expect(canvasElement.querySelector('dialog').open).toBe(true))
}

const renameDialog = ({ id, size = 'small', closeLabel = '' }) => ({ open }) => DialogController.render({
  id,
  size,
  values: { open, closeLabel },
  slots: {
    heading: 'Rename document',
    subtitle: 'The name changes on your reMarkable too.',
    default: nameField(id),
    buttons: [CANCEL, acting('Rename')]
  }
})

const moveDialog = (id) => ({ open, selected }) => DialogController.render({
  id,
  size: 'small',
  values: { open },
  slots: {
    heading: `Move “${DOCUMENT}”`,
    subtitle: 'Choose a folder on your reMarkable.',
    default: folderPicker(id, selected),
    buttons: [CANCEL, acting('Move here')]
  }
})

const batchFolderDialog = (id) => ({ open, selected }) => DialogController.render({
  id,
  size: 'small',
  values: { open },
  slots: {
    heading: `Change the folder for ${SITES.length} sites`,
    subtitle: `${SITES.join(', ')}: their next downloads go to the folder you choose.`,
    default: folderPicker(id, selected),
    buttons: [CANCEL, acting('Change folder')]
  }
})

const batchProgressDialog = (id) => ({ open }) => DialogController.render({
  id,
  size: 'large',
  values: { open, closeLabel: 'Close' },
  slots: {
    heading: 'Moving 3 documents to /Papers',
    subtitle: 'You can close this window: the move goes on.',
    default: batchProgress(),
    buttons: [{ slots: { default: 'Stop the rest' } }, acting('Done')]
  }
})

/**
 * A dialog open in place, not as a modal, on the backdrop's veil, with its label: for the Overview, which shows
 * several at once. The figure takes its panel's whole width (example() takes its content's), so the dialog never
 * grows wider than the panel.
 *
 * @param {string} label
 * @param {object} options Dialog's render arguments
 * @returns {import('lit-html').TemplateResult}
 */
const inPlace = (label, options) => html`
  <figure class="tw:m-0 tw:flex tw:flex-col tw:gap-2">
    <div class="tw:flex tw:justify-center tw:bg-backdrop tw:p-4">
      ${DialogController.render({ ...options, classes: { 'tw:relative': true, 'tw:max-w-[calc(100vw-32px)]': false, 'tw:max-w-full': true } })}
    </div>
    <figcaption class="tw:text-xs tw:text-ink-muted">${label}</figcaption>
  </figure>`

// One example per size, each with the content it is drawn with on the sheet.
const SIZES = [
  {
    size: 'small',
    label: 'Small · 400px, every agreed screen',
    slots: (id) => ({ heading: 'Rename document', default: nameField(id), buttons: [CANCEL, acting('Rename')] })
  },
  {
    size: 'medium',
    label: 'Medium · 560px, the default',
    slots: (id) => ({ heading: `Move “${DOCUMENT}”`, default: folderPicker(id, 'papers'), buttons: [CANCEL, acting('Move here')] })
  },
  {
    size: 'large',
    label: 'Large · 800px, with a subtitle and a close button',
    closeLabel: 'Close',
    slots: () => ({
      heading: 'Moving 3 documents to /Papers',
      subtitle: 'You can close this window: the move goes on.',
      default: batchProgress(),
      buttons: [{ slots: { default: 'Stop the rest' } }, acting('Done')]
    })
  }
]

const overview = (appearance) => column(...SIZES.map(({ size, label, closeLabel = '', slots }) => {
  const id = `overview-${appearance}-${size}`
  return inPlace(label, { id, size, values: { closeLabel }, slots: slots(id) })
}))

export const Overview = {
  render: () => showcase(section({
    title: 'Dialog',
    description: 'A modal window that asks for one decision or a few fields, then gets out of the way: a heading under ' +
      'the ink rule, an optional subtitle and close button, the body, and the buttons, the safe one first and the ' +
      'acting one last. Shown open in place here, on the backdrop\'s veil; the other stories open it as a modal.'
  }, group('Sizes, in light and dark', appearances(overview)))),
  // A dialog is hidden until it opens: these open in place (not as modals, so all six show at once).
  play: async ({ canvasElement }) => {
    canvasElement.querySelectorAll('dialog').forEach(dialog => dialog.show())
  }
}

export const Playground = {
  ...playground(DialogController, {
    args: {
      open: true,
      slots: {
        heading: 'Rename document',
        subtitle: 'The name changes on your reMarkable too.',
        default: 'Try the size and the close button from the Controls panel. Escape closes it; switch open off and on to open it again.',
        buttons: [CANCEL, acting('Rename')]
      }
    }
  })
}

export const Anatomy = {
  render: () => showcase(section({
    title: 'Anatomy',
    description: 'The 2px ink rule over the header; the heading in Literata, which names the dialog, and the subtitle ' +
      'under it, which describes it; the close button, here because a close label is given; the body with a field, ' +
      'which gets focus first; the footer on the page tone, the safe button first and the acting one last.'
  }, examples(example('Small, subtitle, close button, a field', dialogView({
    id: 'anatomy', trigger: 'Rename…', dialog: renameDialog({ id: 'anatomy', closeLabel: 'Close' })
  }))))),
  play: openTheDialog
}

export const Medium = {
  render: () => showcase(section({
    title: 'Medium',
    description: 'The default size, 560px: the same Rename dialog with room to spare, for bodies that need more width ' +
      'than one field.'
  }, examples(example('Medium · Rename', dialogView({ id: 'medium', trigger: 'Rename…', dialog: renameDialog({ id: 'medium', size: 'medium' }) }))))),
  play: openTheDialog
}

export const Large = {
  render: () => showcase(section({
    title: 'Large',
    description: 'A batch with its progress and per-item results (R2): 800px, never wider than the window. The ' +
      'progress is announced from a live region inside the dialog.'
  }, examples(example('Large · a batch in progress', dialogView({ id: 'large', trigger: 'Show the move…', dialog: batchProgressDialog('large') }))))),
  play: openTheDialog
}

export const Rename = {
  render: () => showcase(section({
    title: 'Rename · Op11',
    description: 'A small dialog with one field: focus lands in it, so typing can start at once. Cancel, then Rename.'
  }, examples(example('Rename a document', dialogView({ id: 'rename', trigger: 'Rename…', dialog: renameDialog({ id: 'rename' }) }))))),
  play: openTheDialog
}

export const MoveToAFolder = {
  name: 'Move to a folder',
  render: () => showcase(section({
    title: 'Move to a folder · Op13',
    description: 'The folder picker, a TreeController, fills the body: focus lands on the chosen folder, and arrows move between ' +
      'folders. "Move here" moves the document to the chosen one.'
  }, examples(example('Move a document', dialogView({ id: 'move', trigger: 'Move…', dialog: moveDialog('move') }))))),
  play: openTheDialog
}

export const BatchChangeTheFolder = {
  name: 'Batch: change the folder',
  render: () => showcase(section({
    title: 'Batch: change the folder · Cm18',
    description: 'The same picker for several sites at once: the subtitle names them, and the acting button applies ' +
      'the folder to all of them.'
  }, examples(example('Change the folder for 3 sites', dialogView({ id: 'batch', trigger: 'Change folder…', dialog: batchFolderDialog('batch') }))))),
  play: openTheDialog
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'The trigger opens it and focus moves to the field. Tab and Shift+Tab stay inside, since the page ' +
      'behind is inert. Escape closes it, and focus goes back to the trigger. Try it with the keyboard.'
  }, examples(example('Focus in, kept, and back', dialogView({ id: 'keyboard', trigger: 'Rename…', dialog: renameDialog({ id: 'keyboard', closeLabel: 'Close' }) }))))),
  play: async ({ canvasElement }) => {
    const trigger = triggerIn(canvasElement)
    const dialog = canvasElement.querySelector('dialog')
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(true))
    await expect(document.activeElement).toBe(dialog.querySelector('input'))
    await userEvent.tab()
    await expect(dialog.contains(document.activeElement)).toBe(true)
    // user-event's Tab doesn't know the page is inert, so the browser checks it: nothing behind can take focus.
    await expect(dialog.matches(':modal')).toBe(true)
    const focused = document.activeElement
    trigger.focus()
    await expect(document.activeElement).toBe(focused)
    // A synthetic Escape never reaches the browser's dialog: requestClose() runs what Escape does (cancel, then close).
    dialog.requestClose()
    await waitFor(() => expect(dialog.open).toBe(false))
    await expect(document.activeElement).toBe(trigger)
  }
}

const longDialog = ({ open }) => DialogController.render({
  id: 'long',
  values: { open },
  slots: {
    heading: 'Sites that send to your reMarkable',
    subtitle: `${MANY_SITES.length} sites, each with its own folder.`,
    default: html`<ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-2 tw:p-0">
      ${MANY_SITES.map(site => html`<li>${TextController.render({ slots: { default: site } })}</li>`)}
    </ul>`,
    buttons: [acting('Close')]
  }
})

export const LongContent = {
  render: () => showcase(section({
    title: 'Long content',
    description: 'The dialog is never taller than the window minus 32px: the body scrolls, and the header and the ' +
      'footer stay in view.'
  }, examples(example('A body taller than the window', dialogView({ id: 'long', trigger: 'Show the sites…', dialog: longDialog }))))),
  play: openTheDialog
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'The same dialog on a dark page: the surface, the ink rule and the footer\'s tone come from the ' +
      'theme, and the backdrop is the same veil as in light.'
  }, examples(example('Rename, in dark', dialogView({ id: 'dark', trigger: 'Rename…', dialog: renameDialog({ id: 'dark', closeLabel: 'Close' }) }))))),
  play: openTheDialog
}
