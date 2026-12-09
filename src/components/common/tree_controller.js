import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { TreeItemController } from './tree_item_controller.js'

/** How long, in ms, letters typed one after another add up to one name. */
const TYPE_AHEAD_DELAY = 500

const ITEM = '[role="treeitem"]'

/**
 * A list of nested items that open and close, of which one can be chosen,
 * with the keyboard of the WAI-ARIA tree view pattern: Down and Up, Right and
 * Left to open and close, Home and End, Enter to choose, and typing a name to
 * jump. Children can be loaded when an item is first opened: the item shows a
 * spinner row, or an error row when loading failed, and the tree says so in
 * its live region.
 *
 * The items are TreeItem options. Their `select`, `expand` and `collapse`
 * events bubble here, where the caller listens once; each reports the item's
 * `id`. The caller keeps `expanded` and `selected` in its data and passes
 * them back on its next render. It knows nothing about folders: the folder
 * picker gives it folders only, their icon and the loading.
 *
 * One Tab stop for the whole tree (a roving tabindex): the item that had
 * focus last, otherwise the chosen one, otherwise the first.
 *
 * @example
 * const folder = { values: { name: 'folder' } }
 * Tree.render({
 *   values: { loadingText: 'Loading folders' },
 *   aria: { label: 'Folders on your reMarkable' },
 *   slots: {
 *     items: [
 *       { id: 'folder-root', values: { hasChildren: true, expanded: true }, slots: { default: 'My files', icon: folder, items: [
 *         { id: 'folder-books', values: { hasChildren: true }, slots: { default: 'Books', icon: folder } },
 *         { id: 'folder-papers', values: { selected: true }, slots: { default: 'Papers', icon: folder } }
 *       ] } }
 *     ]
 *   },
 *   actions: {
 *     select: this.boundMethodToChildComponent('folderChosen'),    // event.detail.id
 *     expand: this.boundMethodToChildComponent('loadSubfolders')   // event.detail.id
 *   }
 * })
 */
export class TreeController extends BaseComponent {
  static {
    this.defaultTag('ul', { allowed: ['ul'] })
    this.attribute({ role: 'tree' })
    this.classes('tw:m-0 tw:p-1 tw:list-none tw:bg-surface tw:border tw:border-edge tw:font-ui tw:text-sm')
    this.rendersMany('items', { component: TreeItemController, required: true })
    this.value('loadingText', StimulusValueTypes.String, { default: '' })
    // what its live region says: set when an item starts loading or fails
    this.value('announcement', StimulusValueTypes.String, { default: '' })
    // the items' events bubble to the tree, so the caller listens once, here
    this.actions({
      select: 'yo-common--tree-item:select',
      expand: 'yo-common--tree-item:expand',
      collapse: 'yo-common--tree-item:collapse',
      // Down, Up, Home, End, type-ahead
      navigate: 'keydown',
      // an item started loading or failed
      announce: 'yo-common--tree-item:announce',
      // the focused item becomes the Tab stop
      trackFocus: 'focusin'
    })
    this.validates('treeMustHaveAName')
  }

  /** @type {string} the letters typed so far */
  #typed = ''
  /** @type {number} when the last letter was typed */
  #typedAt = 0

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static treeMustHaveAName ({ aria }) {
    return Boolean(aria?.label || aria?.labelledby)
  }

  static template () {
    const setsize = this.slots.items.length
    // The items are reused by position, not keyed by id with repeat(): a typed slot doesn't expose its id. A list
    // that keeps its order (the folder picker's) keeps its elements and focus.
    // The live region is always there, empty at first, so screen readers say what is set in it later. A tree may
    // only hold treeitems and groups, so it is a group, in an <li> with no role of its own.
    return html`
      ${this.slots.items.map((item, index) =>
        item.render({ values: { level: 1, posinset: index + 1, setsize, loadingText: this.loadingText } }))}
      <li role="none" class="tw:sr-only"><div role="group" aria-live="polite">${this.announcement}</div></li>`
  }

  connect () {
    const items = this.#items
    this.#makeTabStop(items.find(item => item.getAttribute('aria-selected') === 'true') ?? items[0])
  }

  /** The select action's own method, before the caller's: the item has already acted. */
  select () {}

  /** The expand action's own method, before the caller's: the item has already opened. */
  expand () {}

  /** The collapse action's own method, before the caller's: the item has already closed. */
  collapse () {}

  /**
   * Moves the focus between the visible items, in page order: Down, Up,
   * Home, End, and typing the start of a name. Right, Left and Enter are the
   * focused item's own.
   *
   * @param {KeyboardEvent} event
   */
  navigate (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || !event.target.matches(ITEM)) return
    const items = this.#items
    const index = items.indexOf(event.target)
    const next = {
      ArrowDown: () => items[index + 1],
      ArrowUp: () => items[index - 1],
      Home: () => items[0],
      End: () => items.at(-1)
    }[event.key]
    if (next) {
      event.preventDefault()
      next()?.focus()
    } else if (this.#isTyping(event)) {
      event.preventDefault()
      this.#typeAhead(event, items, index)
    }
  }

  /**
   * An item started loading or failed: its live region says the item's row.
   *
   * @param {CustomEvent} event
   */
  announce (event) {
    this.announcementValue = event.detail.text
  }

  /**
   * The focused item, by key or by click, becomes the one Tab stop.
   *
   * @param {FocusEvent} event
   */
  trackFocus (event) {
    if (event.target.matches(ITEM)) this.#makeTabStop(event.target)
  }

  /**
   * @param {KeyboardEvent} event
   * @returns {boolean} whether it is a letter of a name: a space only once a name has started
   */
  #isTyping (event) {
    return event.key.length === 1 && (event.key !== ' ' || this.#typedRecently())
  }

  /** @returns {boolean} whether a name is being typed: a letter came less than 500 ms ago */
  #typedRecently () {
    return this.#typed !== '' && Date.now() - this.#typedAt < TYPE_AHEAD_DELAY
  }

  /**
   * Focuses the next item whose name starts with the letters typed, wrapping
   * round. A first letter looks from the item after the focused one; the
   * next letters keep the focused item when it still matches.
   *
   * @param {KeyboardEvent} event
   * @param {HTMLElement[]} items
   * @param {number} index the focused item's
   */
  #typeAhead (event, items, index) {
    this.#typed = this.#typedRecently() ? this.#typed + event.key : event.key
    this.#typedAt = Date.now()
    const start = this.#typed.length === 1 ? index + 1 : index
    const inOrder = [...items.slice(start), ...items.slice(0, start)]
    inOrder.find(item => this.#startsWith(item, this.#typed))?.focus()
  }

  /**
   * @param {HTMLElement} item
   * @param {string} letters
   * @returns {boolean} whether the item's name starts with the letters, ignoring case and accents
   */
  #startsWith (item, letters) {
    const label = item.hasAttribute('aria-labelledby') && document.getElementById(item.getAttribute('aria-labelledby'))
    if (!label) return false
    return label.textContent.trim().slice(0, letters.length).localeCompare(letters, undefined, { sensitivity: 'base' }) === 0
  }

  /** @param {HTMLElement | undefined} item */
  #makeTabStop (item) {
    if (!item) return
    this.element.querySelectorAll(`${ITEM}[tabindex="0"]`).forEach(other => { other.tabIndex = -1 })
    item.tabIndex = 0
  }

  /** @returns {HTMLElement[]} the visible items in page order: closed items' children are not in the page */
  get #items () {
    return [...this.element.querySelectorAll(ITEM)]
  }
}
