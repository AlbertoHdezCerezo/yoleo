import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { UnderlineNavPanelController } from './underline_nav_panel_controller.js'
import { UnderlineNavTabController } from './underline_nav_tab_controller.js'

/**
 * Underline tabs over the panel of the selected one: a 40px row of
 * UnderlineNavTab buttons, each with its label and an optional Counter, on a
 * 1px line, then an UnderlineNavPanel per tab, of which only the selected
 * one shows. Tabs and panels go together by order: the first panel is the
 * first tab's.
 *
 * It follows the WAI-ARIA tabs pattern: a `tablist` named by `label`, `tab`s
 * that control their `tabpanel`s, and one Tab stop for the tabs, the
 * selected one. Left and Right move to the previous and next tab, wrapping
 * round, Home and End to the first and last. Moving selects (automatic
 * activation), since every panel is already rendered.
 *
 * The nav owns the choice: a click or a key selects another tab and shows
 * its panel at once, with nothing for the caller to do. `selected` is the
 * tab it starts on, by position.
 *
 * @example
 * UnderlineNav.render({
 *   values: { label: 'Download' },
 *   slots: {
 *     tabs: [{ slots: { default: 'Attempts', counter: { values: { count: attempts.length } } } }],
 *     panels: [{ slots: { default: attemptCards } }]
 *   }
 * })
 */
export class UnderlineNavController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-6')
    // the tab list's name
    this.value('label', StimulusValueTypes.String, { default: '' })
    // the selected tab's position, from 0
    this.value('selected', StimulusValueTypes.Number, { default: 0 })
    this.target('tablist')
    this.rendersMany('tabs', { component: UnderlineNavTabController, required: true })
    this.rendersMany('panels', { component: UnderlineNavPanelController, required: true })

    this.validates('mustBeNamed', 'mustHaveAPanelPerTab', 'selectedMustBeATab')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustBeNamed ({ label }) {
    return label.trim() !== ''
  }

  /**
   * Tabs and panels go together by order, so there are as many of each.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveAPanelPerTab ({ slots }) {
    return slots.tabs.length === slots.panels.length
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectedMustBeATab ({ selected, slots }) {
    return Number.isInteger(selected) && selected >= 0 && selected < slots.tabs.length
  }

  static template () {
    const tabId = index => `${this.id}-tab-${index}`
    const panelId = index => `${this.id}-panel-${index}`
    const tablist = this.htmlTag('div', {
      attributes: { role: 'tablist' },
      aria: { label: this.label },
      classes: 'tw:flex tw:gap-6 tw:border-b tw:border-line',
      stimulus: [
        this.stimulus.target('tablist'),
        this.stimulus.action('click', 'choose'),
        this.stimulus.action('keydown', 'navigate')
      ]
    })
    // Tabs and panels keep no state of their own, so lit reusing them by position needs no repeat().
    return html`
      ${tablist.render(this.slots.tabs.map((tab, index) => tab.render({
        id: tabId(index),
        selected: index === this.selected,
        aria: { controls: panelId(index) }
      })))}
      ${this.slots.panels.map((panel, index) => panel.render({
        id: panelId(index),
        values: { shown: index === this.selected },
        aria: { labelledby: tabId(index) }
      }))}`
  }

  /**
   * The tab list's click: selects the tab pressed.
   *
   * @param {MouseEvent} event
   */
  choose (event) {
    const index = this.#tabs.indexOf(event.target.closest('[role="tab"]'))
    if (index !== -1) this.selectedValue = index
  }

  /**
   * The tab list's keys: Left and Right move to the previous and next tab,
   * wrapping round, Home and End to the first and last, and select it.
   *
   * @param {KeyboardEvent} event
   */
  navigate (event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const tabs = this.#tabs
    const index = tabs.indexOf(event.target)
    const next = {
      ArrowRight: () => (index + 1) % tabs.length,
      ArrowLeft: () => (index - 1 + tabs.length) % tabs.length,
      Home: () => 0,
      End: () => tabs.length - 1
    }[event.key]
    if (index === -1 || !next) return
    event.preventDefault()
    const position = next()
    this.selectedValue = position
    tabs[position].focus()
  }

  /** @returns {HTMLElement[]} the tabs, in order: the tab list holds nothing else */
  get #tabs () {
    return [...this.tablistTarget.children]
  }
}
