import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconController } from './icon_controller.js'
import { InlineMessageController } from './inline_message_controller.js'
import { Floating } from './mixins/floating.js'
import { TextController } from './text_controller.js'
import { TreeController } from './tree_controller.js'

/** The least space between the popover and the window's edges, in px: the 16px in its max-width and max-height. */
const WINDOW_MARGIN = 8

const FOLDER_ICON = { values: { name: 'folder' } }

// The button's look, after TextInput's in-place field: a dashed line under the path at rest, a solid one on hover,
// the ink box while it has keyboard focus or its popover is open, the danger edge when invalid, and hint text with no
// hover while inactive. The states read the picker's data attributes through the named group, and exclude each other
// where they set one property.
const BUTTON = 'tw:flex tw:items-center tw:gap-2 tw:w-full tw:min-w-0 tw:h-8 tw:px-2 tw:bg-transparent tw:text-ink tw:text-left ' +
  'tw:font-content tw:text-[14px] tw:cursor-pointer ' +
  'tw:border tw:border-dashed tw:border-x-transparent tw:border-t-transparent tw:border-b-line ' +
  'tw:outline-offset-0 tw:outline-edge tw:focus-visible:outline ' +
  'tw:group-data-[invalid=false]/folder-picker:group-data-[inactive=false]/folder-picker:not-focus-visible:not-aria-expanded:hover:border-solid ' +
  'tw:group-data-[invalid=false]/folder-picker:group-data-[inactive=false]/folder-picker:not-focus-visible:not-aria-expanded:hover:border-line ' +
  'tw:group-data-[invalid=false]/folder-picker:focus-visible:border-solid tw:group-data-[invalid=false]/folder-picker:focus-visible:border-edge ' +
  'tw:group-data-[invalid=false]/folder-picker:not-focus-visible:aria-expanded:border-solid ' +
  'tw:group-data-[invalid=false]/folder-picker:not-focus-visible:aria-expanded:border-edge tw:aria-expanded:bg-surface ' +
  // an inactive field can't be wrong: the danger edge only while active, as in CodeInput
  'tw:group-data-[inactive=false]/folder-picker:group-data-[invalid=true]/folder-picker:border-solid ' +
  'tw:group-data-[inactive=false]/folder-picker:group-data-[invalid=true]/folder-picker:border-danger ' +
  'tw:group-data-[inactive=false]/folder-picker:group-data-[invalid=true]/folder-picker:outline-danger ' +
  'tw:group-data-[inactive=false]/folder-picker:group-data-[unavailable=true]/folder-picker:cursor-default ' +
  'tw:group-data-[inactive=true]/folder-picker:text-hint tw:group-data-[inactive=true]/folder-picker:cursor-not-allowed'

/** The button's chevron: muted, and hint while inactive (behind the group's variant, so it wins). */
const CHEVRON = 'tw:shrink-0 tw:text-ink-muted tw:group-data-[inactive=true]/folder-picker:text-hint'

/**
 * A folder on the reMarkable as the folder picker lists it: its id, name and
 * path, and either its children, once listed, or whether it has some. The
 * cloud library's folders know their parent, not their children, so the
 * view builds these from them as it lists each level.
 *
 * @example
 * new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [
 *   new PickerFolder({ id: 'books', name: 'Books', path: '/Books', hasChildren: true }),
 *   new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })
 * ] })
 */
export class PickerFolder {
  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id in the cloud
   * @param {string} attributes.name its visible name
   * @param {string} attributes.path where it is, shown on the field's button: `/YoLeo/Papers`, `/` for the top level
   * @param {PickerFolder[] | null} [attributes.children] its folders, or null while they are not listed
   * @param {boolean} [attributes.hasChildren] whether it has folders: whether `children` has any, once listed
   */
  constructor ({ id, name, path, children = null, hasChildren = Boolean(children?.length) }) {
    /** @type {string} */
    this.id = id
    /** @type {string} */
    this.name = name
    /** @type {string} */
    this.path = path
    /** @type {PickerFolder[] | null} */
    this.children = children
    /** @type {boolean} */
    this.hasChildren = hasChildren
  }

  /** @returns {boolean} whether it has folders the view has not listed yet */
  get awaitsChildren () {
    return this.hasChildren && this.children === null
  }

  /**
   * @param {string} id
   * @returns {PickerFolder | undefined} this folder or the one of that id inside it, at any depth
   */
  find (id) {
    return this.id === id ? this : findFolder(this.children ?? [], id)
  }

  /**
   * @param {string} id
   * @returns {boolean} whether the folder of that id is inside this one, at any depth
   */
  contains (id) {
    return (this.children ?? []).some(child => child.find(id))
  }
}

/**
 * How the user chooses a folder on their reMarkable, in one of two
 * presentations. `field` is the Folder field's button, the current path over
 * a dashed line, which opens the folders as a popover under it (New
 * download, the widget, the configuration editor). `tree` is the folders
 * alone, for the body of a Dialog the view builds (Move, the folder of
 * several sites, the Folder filter). Both list folders only, under the
 * caller's hint.
 *
 * Folders that have children not listed yet show a loading row when opened,
 * and the picker runs `expand` once for each, so the view lists them and
 * passes the new `folders`. Choosing a folder runs `choose` with its id and
 * path; the picker marks it and, in the field, shows its path, closes the
 * popover and gives focus back to the button. When the cloud can't be
 * reached (`unavailable`), the field keeps its path and says why under it
 * instead of opening. While a form is being sent (`inactive`), the field's
 * button stays in the Tab order (`aria-disabled`) and doesn't open.
 *
 * `folders` always holds the top level: before anything is listed, the
 * view passes My files, with children not listed yet, and `loading`. Only
 * an unavailable field needs none.
 *
 * The picker keeps `path` and `selectedId` itself once a folder is chosen,
 * as long as the view passes the same ones as before: a view that refuses
 * a choice passes other ones, or renders a new picker.
 *
 * The popover is a `popover="auto"` in the browser's top layer, kept under
 * the button by the Floating mixin; the browser opens it from the button and
 * closes it on a click elsewhere, and the picker mirrors that in `open`.
 *
 * @example
 * // New download (Fn04 → Fn20)
 * FolderPicker.render({
 *   values: { path: '/YoLeo', selectedId: 'yoleo', label: 'Folder', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
 *   props: { folders: this.folders },
 *   slots: { hint: 'Only folders are listed, never your documents.' },
 *   actions: {
 *     choose: this.boundMethodToChildComponent('folderChosen'),   // event.detail: { id, path }
 *     expand: this.boundMethodToChildComponent('listFolder')      // event.detail: { id }
 *   }
 * })
 *
 * @example
 * // Move (Op13): the tree in the body of a small Dialog
 * FolderPicker.render({
 *   presentation: 'tree',
 *   values: { selectedId, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
 *   props: { folders: this.folders },
 *   slots: { hint: 'Only folders are listed, never your documents.' }
 * })
 */
export class FolderPickerController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:group/folder-picker tw:flex tw:flex-col tw:min-w-0')
    this.variants('presentation', { field: 'tw:relative tw:w-full tw:gap-1', tree: 'tw:gap-2' }, { default: 'field' })
    // no look of their own: the tree's loading row, the button's edge and text, and the message under it
    this.variants('loading', { false: '', true: '' }, { default: false })
    this.variants('invalid', { false: '', true: '' }, { default: false })
    this.variants('unavailable', { false: '', true: '' }, { default: false })
    this.variants('inactive', { false: '', true: '' }, { default: false })
    this.value('path', StimulusValueTypes.String, { default: '' })
    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('selectedId', StimulusValueTypes.String, { default: '' })
    this.value('treeLabel', StimulusValueTypes.String, { default: '' })
    this.value('loadingText', StimulusValueTypes.String, { default: '' })
    // the popover's own state, set by toggled(), or by the caller to open it
    this.value('open', StimulusValueTypes.Boolean)
    // set by the picker itself: the folders open when a folder was last chosen, so they stay open
    this.value('openFolderIds', StimulusValueTypes.Array)
    // set by FormControl (#197), as on its other controls. `required` is accepted but not written: ARIA allows no
    // aria-required on a button, and the picker always holds a folder; FormControl's mark shows it.
    this.value('inputId', StimulusValueTypes.String, { default: '' })
    this.value('describedby', StimulusValueTypes.String, { default: '' })
    this.value('required', StimulusValueTypes.Boolean)
    // set by FormControl (#259): the id of its label, which names the button with the path after it
    this.value('labelledby', StimulusValueTypes.String, { default: '' })
    this.prop('folders')
    this.rendersOne('hint', { required: true })
    this.rendersOne('unavailableMessage')
    this.target('button')
    this.target('popover')
    this.actions({ choose: 'yo-common--folder-picker:choose', expand: 'yo-common--folder-picker:expand' })
    this.validates('treeMustHaveALabel', 'fieldMustHaveALabelOrAnInputId', 'unavailableNeedsAMessage')
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))
  }

  /** @type {Set<string>} the folders whose children `expand` has asked the view for */
  #requested = new Set()
  /** @type {boolean} whether the browser shows the popover now, which `open` follows */
  #shown = false

  /**
   * Screen readers name the tree by the caller's words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static treeMustHaveALabel ({ treeLabel }) {
    return Boolean(treeLabel)
  }

  /**
   * The field's button is named by its own `label`, or by FormControl's
   * label, a `<label for>` pointing at `inputId` (#197) that `labelledby`
   * also names it by (#259).
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static fieldMustHaveALabelOrAnInputId ({ presentation, label, inputId }) {
    return presentation !== 'field' || Boolean(label || inputId)
  }

  /**
   * A field that can't open says why.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static unavailableNeedsAMessage ({ unavailable, slots }) {
    return !unavailable || Boolean(slots.unavailableMessage)
  }

  /**
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return this.presentation === 'tree' ? FolderPickerController.treePresentation(this) : FolderPickerController.fieldPresentation(this)
  }

  /**
   * The tree and the hint under it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @returns {import('lit-html').TemplateResult}
   */
  static treePresentation (picker) {
    return html`${FolderPickerController.tree(picker)}${FolderPickerController.hint(picker)}`
  }

  /**
   * The button, then either the popover with the tree and the hint, or, when
   * the cloud can't be reached, the message saying so.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @returns {import('lit-html').TemplateResult}
   */
  static fieldPresentation (picker) {
    const popoverId = `${picker.id}-popover`
    const messageId = `${picker.id}-unavailable`
    const pathId = `${picker.id}-path`
    const available = !picker.unavailable
    const button = picker.htmlTag('button', {
      id: picker.inputId || null,
      attributes: { type: 'button', title: picker.path || null, popovertarget: available && !picker.inactive ? popoverId : null },
      aria: {
        // a <label for> would name the button without the path, the field's value: the label, then the path
        labelledby: picker.labelledby ? `${picker.labelledby} ${pathId}` : null,
        disabled: picker.inactive || null,
        label: picker.label ? `${picker.label}: ${picker.path}` : null,
        haspopup: available ? 'tree' : null,
        expanded: available ? picker.open : null,
        controls: available ? `${picker.id}-tree` : null,
        describedby: [picker.describedby, picker.unavailable && messageId].filter(Boolean).join(' ') || null,
        invalid: (picker.invalid && !picker.inactive) || null
      },
      classes: BUTTON,
      stimulus: [picker.stimulus.target('button')]
    })
    // a button that can't open shows no chevron
    const chevron = available ? IconController.render({ classes: CHEVRON, values: { name: picker.open ? 'chevron-up' : 'chevron-down' } }) : nothing
    return html`
      ${button.render(html`<span id=${pathId} class="tw:flex-1 tw:min-w-0 tw:truncate">${picker.path}</span>${chevron}`)}
      ${available ? FolderPickerController.popover(picker, popoverId) : FolderPickerController.unavailableMessage(picker, messageId)}`
  }

  /**
   * The popover: a panel with the tree and the hint, under the button.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @param {string} id
   * @returns {import('lit-html').TemplateResult}
   */
  static popover (picker, id) {
    return picker.htmlTag('div', {
      id,
      attributes: { popover: 'auto' },
      // The browser hides a closed popover with display: none; `open:` (:popover-open) keeps it so. Fixed in the top
      // layer by the browser; Floating sets its top and left, and toggled() its width, the button's.
      classes: 'tw:open:flex tw:flex-col tw:min-w-60 tw:max-w-[calc(100vw-16px)] tw:max-h-[min(24rem,calc(100vh-16px))] ' +
        'tw:m-0 tw:inset-auto tw:p-0 tw:bg-surface tw:text-ink tw:border tw:border-edge tw:shadow-hard',
      stimulus: [
        picker.stimulus.target('popover'),
        picker.stimulus.action('toggle', 'toggled'),
        picker.stimulus.action('keydown', 'dismiss'),
        picker.stimulus.action('resize', 'followAnchor', { target: 'window' }),
        // scrolling inside a list doesn't bubble to the window: listened to on the way down
        picker.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture', 'passive'] })
      ]
    }).render(html`
      ${FolderPickerController.tree(picker, { 'tw:border': false, 'tw:overflow-y-auto': true, 'tw:min-h-0': true })}
      ${FolderPickerController.hint(picker, 'tw:px-3 tw:py-2 tw:border-t tw:border-line')}`)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @param {string} id
   * @returns {import('lit-html').TemplateResult}
   */
  static unavailableMessage (picker, id) {
    // lined up with the path, inside the button's padding
    return InlineMessageController.render({ id, tag: 'p', variant: 'attention', classes: 'tw:px-2', slots: { default: picker.slots.unavailableMessage } })
  }

  /**
   * The Tree of the folders, named by `treeLabel` and described by the hint.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @param {Record<string, boolean>} [classes] the popover's changes to the tree's look
   * @returns {import('lit-html').TemplateResult}
   */
  static tree (picker, classes = {}) {
    return TreeController.render({
      id: `${picker.id}-tree`,
      classes,
      aria: { label: picker.treeLabel, describedby: `${picker.id}-hint` },
      values: { loadingText: picker.loadingText },
      slots: { items: FolderPickerController.items(picker, picker.folders, { topLevel: true }) },
      actions: {
        select: picker.boundMethodToChildComponent('requestChoose'),
        expand: picker.boundMethodToChildComponent('requestExpand')
      }
    })
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @param {string} [classes] where it sits
   * @returns {import('lit-html').TemplateResult}
   */
  static hint (picker, classes = '') {
    return TextController.render({ tag: 'p', id: `${picker.id}-hint`, font: 'ui', size: 'small', tone: 'muted', classes, slots: { default: picker.slots.hint } })
  }

  /**
   * The TreeItem options for some folders and their listed children. The
   * top level and the folders above the chosen one start open, so it shows,
   * and so do the folders that were open when a folder was last chosen, so a
   * choice never closes one (the user can close them); a folder whose
   * children are not listed yet shows the loading row when opened; while
   * `loading`, the top level shows it open.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} picker
   * @param {PickerFolder[]} folders
   * @param {{ topLevel?: boolean }} [options]
   * @returns {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments[]}
   */
  static items (picker, folders, { topLevel = false } = {}) {
    const loadingTop = topLevel && picker.loading
    return folders.map(folder => ({
      // unique in the page, whichever other picker lists the same folders
      id: `${picker.id}-folder-${folder.id}`,
      values: {
        hasChildren: folder.hasChildren || loadingTop,
        expanded: topLevel || folder.contains(picker.selectedId) || picker.openFolderIds.includes(folder.id),
        loading: loadingTop || folder.awaitsChildren,
        selected: folder.id === picker.selectedId
      },
      slots: { default: folder.name, icon: FOLDER_ICON, items: loadingTop ? [] : FolderPickerController.items(picker, folder.children ?? []) }
    }))
  }

  /**
   * A caller's `open` opens or closes the popover; the browser's own opening
   * and closing set it too, through toggled().
   *
   * @param {boolean} open
   */
  openValueChanged (open) {
    if (!this.hasPopoverTarget || open === this.#shown) return
    if (open) this.popoverTarget.showPopover()
    else this.popoverTarget.hidePopover()
  }

  /**
   * The choose action's own method, before the caller's: the picker marks
   * the folder and, in the field, shows its path, closes the popover and
   * gives focus back to the button.
   *
   * @param {CustomEvent} event its detail has the folder's `id` and `path`
   */
  choose ({ detail: { id, path } }) {
    // the folders open now stay open, though the chosen one may no longer be inside them
    this.openFolderIdsValue = this.#openFolderIds
    this.selectedIdValue = id
    if (this.presentationValue !== 'field') return
    this.pathValue = path
    this.#close()
  }

  /** The expand action's own method, before the caller's: the view lists the folder's children. */
  expand () {}

  /**
   * A folder was chosen in the tree: the picker reports it as `choose`.
   *
   * @param {CustomEvent} event the tree item's select, its detail has the item's `id`
   */
  requestChoose (event) {
    const folder = this.#folderOf(event)
    if (!folder) return
    this.dispatch('choose', { detail: { id: folder.id, path: folder.path } })
  }

  /**
   * A folder was opened: the first time, when its children are not listed
   * yet, the picker asks the view for them with `expand`.
   *
   * @param {CustomEvent} event the tree item's expand, its detail has the item's `id`
   */
  requestExpand (event) {
    const folder = this.#folderOf(event)
    if (!folder || !folder.awaitsChildren || this.#requested.has(folder.id)) return
    this.#requested.add(folder.id)
    this.dispatch('expand', { detail: { id: folder.id } })
  }

  /**
   * The popover opened or closed: the picker follows. Opened, it takes the
   * button's width, is placed under it and focuses the chosen folder (or
   * the tree's Tab stop). Closed with focus lost on the page (a click
   * outside on nothing focusable), it gives focus back to the button.
   *
   * @param {ToggleEvent} event
   */
  toggled (event) {
    this.#shown = event.newState === 'open'
    this.openValue = this.#shown
    if (!this.#shown) {
      // without scrolling: a popover closed because its button scrolled away leaves the page where it is
      if (document.activeElement === document.body) this.buttonTarget.focus({ preventScroll: true })
      return
    }
    this.popoverTarget.style.width = `${this.buttonTarget.getBoundingClientRect().width}px`
    this.placeFloating()
    const tree = this.popoverTarget.querySelector('[role="tree"]')
    ;(tree.querySelector('[role="treeitem"][aria-selected="true"]') ?? tree.querySelector('[role="treeitem"][tabindex="0"]'))?.focus()
  }

  /**
   * Escape closes the popover without choosing, and only the popover: a
   * dialog around it stays open. Tab closes it and moves on from the button.
   *
   * @param {KeyboardEvent} event
   */
  dismiss (event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.#close()
    } else if (event.key === 'Tab') {
      this.#close()
    }
  }

  /** @returns {HTMLElement} Floating's popover */
  get floatingElement () {
    return this.popoverTarget
  }

  /** @returns {HTMLElement} what Floating places the popover under: the button */
  get floatingAnchor () {
    return this.buttonTarget
  }

  /** @returns {'below'} where Floating opens the popover when there is room */
  get floatingSide () {
    return 'below'
  }

  /** @returns {'start'} the popover lines up with the button's left edge */
  get floatingAlign () {
    return 'start'
  }

  /** @returns {number} the popover's least distance from the window's edges */
  get floatingMargin () {
    return WINDOW_MARGIN
  }

  /** @returns {boolean} whether the popover is open, for Floating */
  get isFloatingOpen () {
    return this.#shown
  }

  /** Closes the popover for Floating, when its button has left the window. */
  hideFloating () {
    this.popoverTarget.hidePopover()
  }

  /**
   * Closes the popover with focus on the button. The button is focused
   * first, so the browser leaves focus there.
   */
  #close () {
    this.buttonTarget.focus()
    this.popoverTarget.hidePopover()
  }

  /**
   * @param {CustomEvent} event a tree item's event, its detail has the item's `id`
   * @returns {PickerFolder | undefined} the folder of that item
   */
  #folderOf (event) {
    return findFolder(this.props.folders, this.#folderIdOf(event.detail.id))
  }

  /**
   * @param {string} itemId a tree item's id
   * @returns {string} the id of its folder
   */
  #folderIdOf (itemId) {
    return itemId.slice(`${this.element.id}-folder-`.length)
  }

  /** @returns {string[]} the ids of the folders open in the tree now */
  get #openFolderIds () {
    return [...this.element.querySelectorAll('[role="treeitem"][aria-expanded="true"]')].map(item => this.#folderIdOf(item.id))
  }
}

/**
 * @param {PickerFolder[]} folders
 * @param {string} id
 * @returns {PickerFolder | undefined} the folder of that id among them, at any depth
 */
function findFolder (folders, id) {
  return folders.reduce((found, folder) => found ?? folder.find(id), undefined)
}
