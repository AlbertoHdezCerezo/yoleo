import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Icon from './icon_controller.js'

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
 * the focus outline.
 *
 * @example
 * // in TreeItem's template
 * TreeItemRow.render({
 *   selected: this.selected,
 *   values: { level: this.level, hasChildren: this.hasChildren, expanded: this.expanded, labelId: `${this.id}-label` },
 *   slots: { default: this.slots.default, icon: this.slots.icon?.render({ classes: ROW_ICON }) },
 *   actions: { choose: this.boundMethodToChildComponent('choose'), toggle: this.boundMethodToChildComponent('toggle') }
 * })
 */
export default class TreeItemRow extends BaseComponent {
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
      ? Icon.render({ classes: ROW_ICON, values: { name: this.expanded ? 'chevron-down' : 'chevron-right' } })
      : html`<span class="tw:size-4"></span>`
    return html`
      ${disclosure.render(chevron)}
      ${this.slots.icon}
      <span id="${this.labelId}" class="tw:truncate">${this.slots.default}</span>`
  }

  /** The choose action's own method, before its TreeItem's: nothing to add. */
  choose () {}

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

  // The indent goes through the CSSOM, as Skeleton's sizes do: a style attribute is refused (#29), and a page's
  // strict Content Security Policy blocks style attributes but not element.style.
  levelValueChanged () {
    this.element.style.setProperty('--yo-tree-level', String(Math.min(this.levelValue, DEEPEST_LEVEL)))
  }
}
