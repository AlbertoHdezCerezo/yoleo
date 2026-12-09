import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { SpinnerComponent } from './spinner_component.js'
import { TextComponent } from './text_component.js'
import { TreeItemRowComponent, DEEPEST_LEVEL, ROW_ICON } from './tree_item_row_component.js'

// The loading and error rows: indented one level below their item (the level it sets on its <li>), in the muted
// colour, with the focus outline of a row when their <li> has focus. A row's height on one line; a long sentence
// wraps, so the caller's words are never cut.
const STATUS_ROW = 'tw:flex tw:items-start tw:gap-2 tw:min-h-8 tw:py-1.5 tw:pr-3 tw:min-w-0 tw:leading-5 tw:text-ink-muted ' +
  'tw:pl-[calc(var(--yo-tree-group-level,2)*1.5rem_-_1rem)] ' +
  'tw:[li:focus-visible>&]:outline tw:[li:focus-visible>&]:-outline-offset-1 tw:[li:focus-visible>&]:outline-edge'

// The spinner or the error icon, in the 24px box where a child's chevron goes.
const STATUS_VISUAL = 'tw:w-6 tw:h-5 tw:-mx-1 tw:flex tw:items-center tw:justify-center tw:shrink-0'

/**
 * One item of a Tree: an `<li role="treeitem">` holding its row (a
 * TreeItemRow) and, when open, a `<ul role="group">` of its children, each a
 * TreeItem, or one row saying they are loading or failed to load. Only ever
 * used through Tree's `items` slot and its own.
 *
 * It opens and closes itself (the chevron, Right and Left) and dispatches
 * `expand` and `collapse`; a click on its row or Enter dispatches `select`.
 * The events report the item's `id` in `detail.id` and bubble to the Tree,
 * where the caller listens once. Its parent (the Tree or a TreeItem) hands it
 * its level, position, set size and the tree's loading text.
 *
 * @example
 * // through Tree's items slot
 * Tree.render({
 *   aria: { label: 'Folders on your reMarkable' },
 *   slots: { items: [{ id: 'folder-root', values: { hasChildren: true, expanded: true }, slots: { default: 'My files', items: [
 *     { id: 'folder-papers', values: { selected: true }, slots: { default: 'Papers', icon: { values: { name: 'folder' } } } }
 *   ] } }] }
 * })
 */
export class TreeItemComponent extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    // focusable, out of the Tab order: the Tree raises one item to tabindex 0
    this.attribute({ role: 'treeitem', tabindex: '-1' })
    // its row shows the focus
    this.classes('tw:outline-none')
    // no look of their own: these drive its ARIA, and its row
    this.value('selected', StimulusValueTypes.Boolean, { default: false })
    this.value('expanded', StimulusValueTypes.Boolean, { default: false })
    this.value('hasChildren', StimulusValueTypes.Boolean, { default: false })
    this.value('loading', StimulusValueTypes.Boolean, { default: false })
    // set by its parent only (the Tree or a TreeItem)
    this.value('level', StimulusValueTypes.Number, { default: 1 })
    this.value('posinset', StimulusValueTypes.Number, { default: 1 })
    this.value('setsize', StimulusValueTypes.Number, { default: 1 })
    this.value('loadingText', StimulusValueTypes.String, { default: '' })
    this.aria({
      selected: ({ selected }) => selected,
      // only items that have children, loaded or not
      expanded: ({ expanded, hasChildren }) => (hasChildren ? expanded : null),
      level: ({ level }) => level,
      posinset: ({ posinset }) => posinset,
      setsize: ({ setsize }) => setsize,
      // the name is the label only, not the chevron, icon or child group
      labelledby: ({ id }) => `${id}-label`
    })
    this.rendersOne('default', { required: true })
    this.rendersOne('icon', { component: IconComponent })
    this.rendersMany('items', { component: TreeItemComponent })
    this.rendersOne('error')
    this.target('group')
    this.target('loadingRow')
    this.target('errorRow')
    this.actions({
      select: 'yo-common--tree-item:select',
      expand: 'yo-common--tree-item:expand',
      collapse: 'yo-common--tree-item:collapse',
      // Right, Left and Enter on itself
      navigate: 'keydown'
    })
    this.validates('itemMustHaveAnId', 'itemsNeedHasChildren')
  }

  /** @type {boolean} whether it has connected, so the rows already there when it does are not announced */
  #connected = false
  /** @type {Element | null} its tree, kept so it can still reach it once it has left the page */
  #tree = null
  /** @type {Element[]} the items it is inside, nearest first, kept for the same reason */
  #ancestorItems = []

  /**
   * The events report the item's id: the caller's, never a generated one.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static itemMustHaveAnId ({ id }) {
    return Boolean(id)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static itemsNeedHasChildren ({ hasChildren, slots }) {
    return hasChildren || slots.items.length === 0
  }

  static template () {
    return html`
      ${TreeItemRowComponent.render({
        selected: this.selected,
        values: { level: this.level, hasChildren: this.hasChildren, expanded: this.expanded, labelId: `${this.id}-label` },
        slots: { default: this.slots.default.render(), icon: this.slots.icon.render({ classes: ROW_ICON }) },
        actions: { choose: this.boundMethodToChildComponent('choose'), toggle: this.boundMethodToChildComponent('toggle') }
      })}
      ${this.expanded ? TreeItemComponent.group(this) : nothing}`
  }

  /**
   * The open item's group: one row while its children load, or when loading
   * them failed, otherwise its children. Nothing when it has none to show.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static group (item) {
    const content = TreeItemComponent.groupContent(item)
    if (content === nothing) return nothing
    return item.htmlTag('ul', {
      attributes: { role: 'group' },
      aria: { labelledby: `${item.id}-label`, busy: item.loading || null },
      classes: 'tw:m-0 tw:p-0 tw:list-none',
      stimulus: [item.stimulus.target('group')]
    }).render(content)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static groupContent (item) {
    if (item.loading) return TreeItemComponent.statusRow(item, 'loadingRow', SpinnerComponent.render(), item.loadingText)
    if (item.slots.error.hasContent) {
      const icon = IconComponent.render({ classes: 'tw:text-danger', values: { name: 'no-access' } })
      return TreeItemComponent.statusRow(item, 'errorRow', icon, item.slots.error.render())
    }
    if (item.slots.items.length === 0) return nothing
    return TreeItemComponent.children(item)
  }

  /**
   * The loading or error row: a treeitem of its own, so arrowing down reaches it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @param {'loadingRow' | 'errorRow'} target
   * @param {unknown} visual
   * @param {unknown} text
   * @returns {import('lit-html').TemplateResult}
   */
  static statusRow (item, target, visual, text) {
    return item.htmlTag('li', {
      attributes: { role: 'treeitem', tabindex: '-1' },
      aria: { level: item.level + 1, posinset: 1, setsize: 1 },
      classes: 'tw:outline-none',
      stimulus: [item.stimulus.target(target)]
    }).render(html`<div class="${STATUS_ROW}"><span class="${STATUS_VISUAL}">${visual}</span>${TextComponent.render({ font: 'ui', tone: 'muted', classes: 'tw:min-w-0 tw:wrap-break-word', slots: { default: text } })}</div>`)
  }

  /**
   * Its children: each gets its level, position and set size, and the
   * tree's loading text, as the Tree does for the top level.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {import('lit-html').TemplateResult[]}
   */
  static children ({ slots, level, loadingText }) {
    const setsize = slots.items.length
    return slots.items.map((child, index) => child.render({
      values: { level: level + 1, posinset: index + 1, setsize, loadingText }
    }))
  }

  connect () {
    this.#connected = true
    this.#tree = this.element.closest('[role="tree"]')
    this.#ancestorItems = ancestorItemsOf(this.element)
  }

  // A re-render removed the item that held the Tab stop, or closed an item above it: the nearest item above it still
  // in the page takes it (the closed one), or, at the top level, the item now last there, where the removed one was.
  disconnect () {
    this.#connected = false
    if (this.element.tabIndex === 0 && this.#tree?.isConnected) {
      this.#takeTheTabStop(this.#ancestorItems.find(item => item.isConnected) ?? lastTopLevelItemOf(this.#tree))
    }
  }

  /** The select action's own method, before the caller's: the item has already acted. */
  select () {}

  /** The expand action's own method, before the caller's: the item has already opened. */
  expand () {}

  /** The collapse action's own method, before the caller's: the item has already closed. */
  collapse () {}

  /**
   * Right, Left and Enter on the focused item. Keys on a child item bubble
   * here too, and are left to that item; Left on its own loading or error row
   * goes back to the item.
   *
   * @param {KeyboardEvent} event
   */
  navigate (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.target === this.element) this.#answer(event)
    else if (event.key === 'ArrowLeft' && this.#isStatusRow(event.target)) this.#focus(event, this.element)
  }

  /**
   * Its row's click, anywhere but the chevron: chooses the item. It stops the
   * click here, so a parent item never takes it.
   *
   * @param {MouseEvent} event
   */
  choose (event) {
    event.stopPropagation()
    this.#select()
  }

  /**
   * Its row's chevron: opens or closes the item. It stops the event here, so
   * a parent item never takes it.
   *
   * @param {CustomEvent} event
   */
  toggle (event) {
    event.stopPropagation()
    if (this.expandedValue) this.#close()
    else this.#open()
  }

  // A loading or error row that appears while the item is open is said in the Tree's live region.
  loadingRowTargetConnected (row) {
    this.#announce(textOf(row))
  }

  errorRowTargetConnected (row) {
    this.#announce(textOf(row))
  }

  loadingRowTargetDisconnected (row) {
    this.#statusRowLeft(row)
  }

  errorRowTargetDisconnected (row) {
    this.#statusRowLeft(row)
  }

  // Closed: when the Tab stop was among its children, it moves to the item.
  groupTargetDisconnected (group) {
    if (!group.isConnected && group.querySelector('[tabindex="0"]')) this.#takeTheTabStop(this.element)
  }

  levelValueChanged () {
    this.element.style.setProperty('--yo-tree-group-level', String(Math.min(this.levelValue + 1, DEEPEST_LEVEL)))
  }

  /** @param {KeyboardEvent} event a key on the item itself */
  #answer (event) {
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault()
        if (!this.hasChildrenValue) return
        if (this.expandedValue) this.#focus(event, this.#firstChild)
        else this.#open()
        break
      case 'ArrowLeft':
        event.preventDefault()
        if (this.hasChildrenValue && this.expandedValue) this.#close()
        else this.#focus(event, this.#parent)
        break
      case 'Enter':
        event.preventDefault()
        this.#select()
        break
    }
  }

  #open () {
    if (!this.hasChildrenValue) return
    this.expandedValue = true
    this.dispatch('expand', { detail: { id: this.element.id } })
  }

  #close () {
    this.expandedValue = false
    this.dispatch('collapse', { detail: { id: this.element.id } })
  }

  #select () {
    this.dispatch('select', { detail: { id: this.element.id } })
  }

  /**
   * @param {KeyboardEvent} event
   * @param {HTMLElement | null} item
   */
  #focus (event, item) {
    event.preventDefault()
    item?.focus()
  }

  /** @param {string} text what the Tree's live region says; empty clears it */
  #announce (text) {
    if (!this.#connected) return
    this.dispatch('announce', { detail: { text } })
  }

  /**
   * A loading or error row left the page (not one that became the other,
   * which keeps its element). The live region is cleared, so the next
   * loading, with the same words, is said again; and when the row held the
   * Tab stop, its first child takes it when the children arrived, the item
   * otherwise.
   *
   * @param {HTMLElement} row
   */
  #statusRowLeft (row) {
    if (row.isConnected) return
    this.#announce('')
    if (row.tabIndex === 0) this.#takeTheTabStop(this.#firstChild ?? this.element)
  }

  /**
   * The row or item that held the Tab stop left the page: the item gives it
   * to another one, and focus too when focus left with it.
   *
   * @param {HTMLElement | null} item
   */
  #takeTheTabStop (item) {
    if (!item || this.#tree?.querySelector('[role="treeitem"][tabindex="0"]')) return
    item.tabIndex = 0
    if (!document.activeElement || document.activeElement === document.body) item.focus()
  }

  /**
   * @param {EventTarget} target
   * @returns {boolean} whether it is the item's own loading or error row
   */
  #isStatusRow (target) {
    return (this.hasLoadingRowTarget && target === this.loadingRowTarget) || (this.hasErrorRowTarget && target === this.errorRowTarget)
  }

  /** @returns {HTMLElement | null} the first row of its open group */
  get #firstChild () {
    return this.hasGroupTarget ? this.groupTarget.querySelector('[role="treeitem"]') : null
  }

  /** @returns {HTMLElement | undefined} the item its group is in, or nothing at the top level */
  get #parent () {
    return ancestorItemsOf(this.element)[0]
  }
}

/**
 * @param {HTMLElement} row a loading or error row
 * @returns {string} its words, on one line
 */
function textOf (row) {
  return row.textContent.replace(/\s+/g, ' ').trim()
}

/**
 * @param {Element} item a tree item
 * @returns {Element[]} the items it is inside, nearest first: none at the top level
 */
function ancestorItemsOf (item) {
  const above = item.parentElement.closest('[role="treeitem"], [role="tree"]')
  return above?.getAttribute('role') === 'treeitem' ? [above, ...ancestorItemsOf(above)] : []
}

/**
 * @param {Element} tree
 * @returns {Element | undefined} its last top-level item
 */
function lastTopLevelItemOf (tree) {
  return [...tree.children].filter(child => child.getAttribute('role') === 'treeitem').at(-1)
}
