import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { DialogController } from './dialog_controller.js'
import { FolderPickerController, PickerFolder } from './folder_picker_controller.js'
import { FormControlController } from './form_control_controller.js'

// Tree's exception (see tree.stories.js): an open item is named by its label only, as the APG tree view asks, which
// axe's label-content-name-mismatch reads as a name that leaves out its children's text.
const OPEN_ITEMS_NAMED_BY_LABEL = { id: 'label-content-name-mismatch', selector: '*:not([role="treeitem"][aria-expanded="true"])' }

export default {
  title: 'Common/FolderPicker',
  parameters: { layout: 'fullscreen', a11y: { config: { rules: [OPEN_ITEMS_NAMED_BY_LABEL] } } }
}

// Made-up content only.
const HINT = 'Only folders are listed, never your documents.'
const TREE_LABEL = 'Folders on your reMarkable'
const LOADING_TEXT = 'Loading folders'
const UNAVAILABLE = 'YoLeo can\'t reach your reMarkable, so it can\'t list its folders.'
const DOCUMENT = 'Attention Is All You Need'
const SITES = ['arxiv.org', 'openreview.net', 'aclanthology.org']
const LOAD_DELAY = 1000

/** @returns {PickerFolder[]} the sheet's folders: My files › Books (not listed yet), Papers, YoLeo › Papers, Work */
const sheetFolders = () => [
  new PickerFolder({
    id: 'root',
    name: 'My files',
    path: '/',
    children: [
      new PickerFolder({ id: 'books', name: 'Books', path: '/Books', hasChildren: true }),
      new PickerFolder({ id: 'papers', name: 'Papers', path: '/Papers', children: [] }),
      new PickerFolder({
        id: 'yoleo',
        name: 'YoLeo',
        path: '/YoLeo',
        children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
      }),
      new PickerFolder({ id: 'work', name: 'Work', path: '/Work', hasChildren: true })
    ]
  })
]

/** The folders the stand-in view lists, by the folder they are in. */
const LATER = {
  books: [
    new PickerFolder({ id: 'novels', name: 'Novels', path: '/Books/Novels', children: [] }),
    new PickerFolder({ id: 'essays', name: 'Essays', path: '/Books/Essays', children: [] })
  ],
  work: [new PickerFolder({ id: 'reports', name: 'Reports', path: '/Work/Reports', children: [] })],
  root: sheetFolders()[0].children
}

/**
 * @param {PickerFolder[]} folders
 * @param {string} id
 * @param {PickerFolder[]} children
 * @returns {PickerFolder[]} the same folders, with the children of that one listed
 */
const listed = (folders, id, children) => folders.map(folder => new PickerFolder({
  id: folder.id,
  name: folder.name,
  path: folder.path,
  hasChildren: folder.hasChildren,
  children: folder.id === id ? children : folder.children && listed(folder.children, id, children)
}))

/**
 * A picker with the view stood in for: a second after a folder is first opened, it lists its children and renders
 * the picker again; with `listsNothing`, it never does, so the loading row stays. With `within`, the picker's options
 * go to that component instead (a FormControl's slot).
 *
 * @param {object} options FolderPicker's render arguments, its folders aside
 * @param {{ folders?: PickerFolder[], listsNothing?: boolean, width?: string, within?: (picker: object) => unknown }} [view]
 * @returns {HTMLDivElement}
 */
const pickerView = (options, { folders = sheetFolders(), listsNothing = false, width = 'tw:w-72', within = picker => FolderPickerController.render(picker) } = {}) => {
  const container = document.createElement('div')
  container.className = `tw:max-w-full ${width}`
  const state = { folders }
  const draw = () => render(within({
    ...options,
    values: { treeLabel: TREE_LABEL, loadingText: LOADING_TEXT, ...options.values },
    props: { folders: state.folders },
    slots: { hint: HINT, ...options.slots }
  }), container)
  container.addEventListener('yo-common--folder-picker:expand', ({ detail: { id } }) => {
    if (listsNothing) return
    setTimeout(() => {
      state.folders = listed(state.folders, id, LATER[id])
      draw()
    }, LOAD_DELAY)
  })
  draw()
  return container
}

/** The Folder field of New download: /YoLeo chosen. */
const field = (id, options = {}, view = {}) => pickerView({
  id,
  ...options,
  values: { label: 'Folder', path: '/YoLeo', selectedId: 'yoleo', ...options.values }
}, view)

/** The tree alone, for a dialog's body. */
const tree = (id, options = {}, view = {}) => pickerView({ id, presentation: 'tree', ...options }, { width: 'tw:w-full', ...view })

/**
 * The Folder row of a form: FormControl labels the picker's button, in its narrow or wide label column, with the
 * view stood in for as on the other fields.
 *
 * @param {string} id
 * @param {{ labelWidth: string, options?: object }} layout
 * @returns {HTMLDivElement}
 */
const labelled = (id, { labelWidth, options = {} }) => pickerView({
  id: `${id}-picker`,
  values: { path: '/YoLeo', selectedId: 'yoleo', ...options.values }
}, {
  width: 'tw:w-96',
  within: picker => FormControlController.render({ id, layout: 'horizontal', labelWidth, slots: { label: 'Folder', folderPicker: picker } })
})

/**
 * A field with room under it for its popover, so the open popover covers nothing else in the story.
 *
 * @param {string} id
 * @param {object} [options]
 * @returns {import('lit-html').TemplateResult}
 */
const openField = (id, options = {}) => html`<div class="tw:h-96">${field(id, options)}</div>`

/**
 * A labelled example as wide as its section, for what is wider than a narrow canvas (a dialog, a form row):
 * example() takes its content's width, so a max-width inside it never holds.
 *
 * @param {string} label
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const wide = (label, content) => html`
  <figure class="tw:m-0 tw:flex tw:flex-col tw:gap-2">
    ${content}
    <figcaption class="tw:text-xs tw:text-ink-muted">${label}</figcaption>
  </figure>`

/**
 * A small dialog open in place, not as a modal, on the backdrop's veil: the play function shows it.
 *
 * @param {string} label
 * @param {string} id
 * @param {{ heading: string, subtitle: string, acting: string, picker?: object }} content
 * @returns {import('lit-html').TemplateResult}
 */
const inADialog = (label, id, { heading, subtitle, acting, picker = {} }) => wide(label, html`
  <div class="tw:flex tw:justify-center tw:bg-backdrop tw:p-4 tw:w-[464px] tw:max-w-full">
    ${DialogController.render({
      id,
      size: 'small',
      classes: { 'tw:relative': true, 'tw:max-w-[calc(100vw-32px)]': false, 'tw:max-w-full': true },
      slots: {
        heading,
        subtitle,
        default: tree(`${id}-picker`, picker),
        buttons: [{ slots: { default: 'Cancel' } }, { variant: 'primary', slots: { default: acting } }]
      }
    })}
  </div>`)

const MOVE = { heading: `Move “${DOCUMENT}”`, subtitle: 'Choose a folder on your reMarkable.', acting: 'Move here' }

// A dialog is hidden until it opens: these open in place (not as modals, so several show at once).
const showTheDialogs = ({ canvasElement }) => canvasElement.querySelectorAll('dialog').forEach(dialog => dialog.show())

const buttonIn = (canvasElement, id) => canvasElement.querySelector(`#${id} > button`)

export const Overview = {
  render: () => showcase(section({
    title: 'FolderPicker',
    description: 'How you choose a folder on your reMarkable: the Folder field\'s button, which opens the folders as ' +
      'a popover under it, or the folders alone in a dialog. Both list folders only, under one hint.'
  },
  group('At rest and in a dialog, in light and dark', appearances(appearance => column(
    example('Field at rest (Fn04)', field(`overview-${appearance}-field`)),
    inADialog('Tree in the Move dialog (Op13)', `overview-${appearance}-move`, { ...MOVE, picker: { values: { selectedId: 'papers' } } })))),
  group('Open (Fn20)', example('The popover under the button, on the chosen folder', openField('overview-open'))))),
  play: async ({ canvasElement }) => {
    showTheDialogs({ canvasElement })
    // showing a dialog closes the popovers that are open, so the field opens after them
    await userEvent.click(buttonIn(canvasElement, 'overview-open'))
    await waitFor(() => expect(buttonIn(canvasElement, 'overview-open').getAttribute('aria-expanded')).toBe('true'))
  }
}

export const Playground = playground(FolderPickerController, {
  args: {
    label: 'Folder',
    path: '/YoLeo',
    selectedId: 'yoleo',
    treeLabel: TREE_LABEL,
    loadingText: LOADING_TEXT,
    props: { folders: sheetFolders() },
    slots: { hint: HINT, unavailableMessage: UNAVAILABLE }
  },
  // the folders are PickerFolders, not data the Controls panel can edit
  argTypes: { props: { table: { disable: true } } },
  frame: component => html`<div class="tw:w-72 tw:max-w-full tw:min-h-96">${component}</div>`
})

export const Field = {
  render: () => showcase(
    section({
      title: 'Open (Fn20)',
      description: 'Pressed, the button gets the ink box and the folders open under it, on the chosen folder. ' +
        'Escape or a click outside closes them; choosing one shows its path and gives focus back to the button.'
    }, example('Open · opened by the view with open: true', openField('field-open', { values: { open: true } }))),
    section({
      title: 'States',
      description: 'A dashed line under the path at rest, solid when you point at it; reached with Tab, the 2px ink ' +
        'edge; invalid, the red edge, from FormControlController; inactive while a form is being sent, in hint text, and it ' +
        'doesn\'t open. A long path is cut with … and shown whole in its tooltip.'
    }, column(
      example('At rest · point at it for the solid line', field('field-rest')),
      example('Focus · reached with Tab', field('field-focus')),
      example('Invalid', field('field-invalid', { invalid: true })),
      example('Inactive · while the form is sent (Fn05)', field('field-inactive', { inactive: true })),
      example('Long path', field('field-long', { values: { path: '/YoLeo/Papers/Machine learning/Transformers/2017' } })))),
    section({
      title: 'In a form',
      description: 'In New download and the widget, after a 48px label (Fn04, Wx07); in the configuration editor, ' +
        'after a 96px label (Cp02). FormControlController lays out the row and labels the button.'
    }, column(
      wide('New download', labelled('field-new-download', { labelWidth: 'narrow' })),
      wide('Configuration editor', labelled('field-configuration', { labelWidth: 'wide', options: { values: { path: '/Papers', selectedId: 'papers' } } }))))),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(buttonIn(canvasElement, 'field-open').getAttribute('aria-expanded')).toBe('true'))
    buttonIn(canvasElement, 'field-focus').focus()
  }
}

export const InADialog = {
  name: 'In a dialog',
  render: () => showcase(section({
    title: 'In a dialog',
    description: 'The folders alone, with the hint, in the body of a small DialogController the view builds with its own ' +
      'heading and buttons. Choose a folder to mark it; opening Books or Work lists their folders after a second.'
  }, column(
    inADialog('Move one document (Op13)', 'dialog-move', { ...MOVE, picker: { values: { selectedId: 'yoleo-papers' } } }),
    inADialog('Move several documents (Op18)', 'dialog-move-several', { ...MOVE, heading: 'Move 3 documents' }),
    inADialog('The folder of several sites (Cp18)', 'dialog-sites', {
      heading: `Change the folder for ${SITES.length} sites`,
      subtitle: `${SITES.join(', ')}: their next downloads go to the folder you choose.`,
      acting: 'Change folder',
      picker: { values: { selectedId: 'papers' } }
    }),
    inADialog('The Folder filter (Q9)', 'dialog-filter', {
      heading: 'Filter by folder',
      subtitle: 'Show the documents of one folder on your reMarkable.',
      acting: 'Filter'
    })))),
  play: showTheDialogs
}

export const Loading = {
  render: () => showcase(
    section({
      title: 'The top level',
      description: 'While the view lists the top level, the tree shows My files open on its loading row.'
    }, example('Loading', tree('loading-top', { loading: true }, {
      folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', hasChildren: true })],
      listsNothing: true,
      width: 'tw:w-72'
    }))),
    section({
      title: 'A folder\'s children',
      description: 'A folder whose folders are not listed yet shows the loading row when opened: the picker runs ' +
        'expand once, and the view passes them a second later. The story opens Books.'
    }, example('Books opens and loads', tree('loading-children', {}, { width: 'tw:w-72' })))),
  play: async ({ canvasElement }) => {
    const books = canvasElement.querySelector('#loading-children-folder-books')
    await userEvent.click(books.querySelector(':scope > div > :first-child'))
    await waitFor(() => expect(books.getAttribute('aria-expanded')).toBe('true'))
  }
}

export const NotConnected = {
  name: 'Not connected',
  render: () => showcase(section({
    title: 'Not connected (Cp10)',
    description: 'When the reMarkable cloud can\'t be reached, the button keeps the current path and doesn\'t open; ' +
      'a message under it, which describes the button, says why.'
  }, appearances(appearance => column(
    example('Not connected', field(`unavailable-${appearance}`, { unavailable: true, slots: { unavailableMessage: UNAVAILABLE } })))))),
  play: ({ canvasElement }) => buttonIn(canvasElement, 'unavailable-light').focus()
}
