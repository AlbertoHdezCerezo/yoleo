import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { TooltipComponent } from './tooltip_component.js'

/** The deepest indent: rows deeper than this keep it. */
export const DEEPEST_LEVEL = 8

/** The chevron and the item's icon: muted, and paper inside the chosen row (the row is the `group`). */
export const ROW_ICON = 'tw:text-ink-muted tw:group-data-[selected=true]:text-on-ink'

/**
 * The row of one Tree item: the chevron of an item that has (or may have)
 * children, the item's icon and its name, cut on one line. Rendered by
 * TreeItem only, from its own options.
 *
 * It only reports clicks: a click on the chevron's box dispatches `toggle`,
 * anywhere else on the row `choose`. The keys stay with TreeItem and Tree,
 * because focus is on the item's `<li>`; the row of the focused `<li>` shows
 * the focus outline. A name cut with an ellipsis shows in full in a
 * Tooltip, on hover and when its item has keyboard focus; screen readers
 * already read it in full, so the bubble adds nothing for them.
 *
 * @example
 * // in TreeItem's template
 * TreeItemRow.render({
 *   selected: this.selected,
 *   values: { level: this.level, hasChildren: this.hasChildren, expanded: this.expanded, labelId: `${this.id}-label` },
 *   slots: { default: this.slots.default.render(), icon: this.slots.icon.render({ classes: ROW_ICON }) },
 *   actions: { choose: this.boundMethodToChildComponent('choose'), toggle: this.boundMethodToChildComponent('toggle') }
 * })
 */
export class TreeItemRowComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // The indent: 8px, then 24px per level, as on the sheet (pl-2, pl-8, pl-14), from the level the live row sets.
    this.classes('tw:group tw:flex tw:items-center tw:gap-2 tw:h-8 tw:pr-3 tw:cursor-pointer tw:min-w-0 ' +
      'tw:pl-[calc(var(--yo-tree-level,1)*1.5rem_-_1rem)] ' +
      // focus is on its <li>: the row of the focused <li> shows it
      'tw:[li:focus-visible>&]:outline tw:[li:focus-visible>&]:-outline-offset-1')
    // yes/no: the chosen item's row; the focus outline in paper on the ink fill
    this.variants('selected', {
      false: 'tw:text-ink tw:hover:bg-sunk tw:[li:focus-visible>&]:outline-edge',
      true: 'tw:bg-ink tw:text-on-ink tw:font-semibold tw:[li:focus-visible>&]:outline-on-ink'
    }, { default: false })
    // set by its TreeItem only
    this.value('level', StimulusValueTypes.Number, { default: 1 })
    this.value('hasChildren', StimulusValueTypes.Boolean, { default: false })
    this.value('expanded', StimulusValueTypes.Boolean, { default: false })
    this.value('labelId', StimulusValueTypes.String, { default: '' })
    // set by the row itself: whether its name is cut, measured in the page
    this.value('truncated', StimulusValueTypes.Boolean, { default: false })
    this.target('label')
    this.rendersOne('default', { required: true })
    // the item's Icon, already rendered: TreeItem validates it as an Icon and gives it the row's colours
    this.rendersOne('icon')
    this.actions({ choose: 'click', toggle: 'yo-common--tree-item-row:toggle' })
  }

  static template () {
    // A 24px-wide box around the 16px chevron: a WCAG 2.2 target, without moving the layout.
    const disclosure = this.htmlTag('span', {
      classes: 'tw:w-6 tw:-mx-1 tw:flex tw:justify-center tw:shrink-0',
      stimulus: this.hasChildren ? [this.stimulus.action('click', 'requestToggle')] : []
    })
    const chevron = this.hasChildren
      ? IconComponent.render({ classes: ROW_ICON, values: { name: this.expanded ? 'chevron-down' : 'chevron-right' } })
      : html`<span class="tw:size-4"></span>`
    const label = this.htmlTag('span', {
      id: this.labelId || null,
      classes: 'tw:truncate',
      stimulus: [this.stimulus.target('label')]
    }).render(this.slots.default.render())
    // In a template of its own: the plain label and the tooltip are both spans built the same way, so lit would
    // otherwise reuse the label's element for the tooltip instead of replacing it.
    const name = this.truncated
      ? html`${TooltipComponent.render({
        id: `${this.id}-name`,
        values: { delay: 'medium' },
        slots: { trigger: label, default: this.slots.default.render() }
      })}`
      : label
    return html`
      ${disclosure.render(chevron)}
      ${this.slots.icon.render()}
      ${name}`
  }

  /** @type {ResizeObserver | undefined} tells it when its name's room changes */
  #resizes
  /** @type {number | undefined} the frame it measures its name on, after a change of room */
  #frame

  /**
   * The choose action's own method, before its TreeItem's: a click on the
   * name's tooltip, whose bubble sits inside the row, is not a choice.
   *
   * @param {MouseEvent} event
   */
  choose (event) {
    if (event.target.closest('[role="tooltip"]')) event.stopImmediatePropagation()
  }

  /** The toggle action's own method, before its TreeItem's: nothing to add. */
  toggle () {}

  /**
   * The chevron's click: not a choice, only a toggle. It stops the click, so
   * the row's own `choose` never sees it, and dispatches the row's `toggle`.
   *
   * @param {MouseEvent} event
   */
  requestToggle (event) {
    event.stopPropagation()
    this.dispatch('toggle')
  }

  disconnect () {
    this.#resizes?.disconnect()
    this.#resizes = undefined
    window.cancelAnimationFrame(this.#frame)
  }

  // The name is measured when it is placed (again when the tooltip wraps it) and whenever its room changes. After a
  // change of room, on the next frame: wrapping it in the tooltip replaces the label, which an observer can't take
  // in while it is still delivering ("ResizeObserver loop completed").
  labelTargetConnected (label) {
    this.#resizes ??= new window.ResizeObserver(() => this.#measureSoon())
    this.#resizes.observe(label)
    this.#measure()
  }

  labelTargetDisconnected (label) {
    this.#resizes?.unobserve(label)
  }

  #measureSoon () {
    window.cancelAnimationFrame(this.#frame)
    this.#frame = window.requestAnimationFrame(() => this.#measure())
  }

  #measure () {
    if (this.hasLabelTarget) this.truncatedValue = this.labelTarget.scrollWidth > this.labelTarget.clientWidth
  }

  // The indent goes through the CSSOM, as Skeleton's sizes do: a style attribute is refused (#29), and a page's
  // strict Content Security Policy blocks style attributes but not element.style.
  levelValueChanged () {
    this.element.style.setProperty('--yo-tree-level', String(Math.min(this.levelValue, DEEPEST_LEVEL)))
  }
}
