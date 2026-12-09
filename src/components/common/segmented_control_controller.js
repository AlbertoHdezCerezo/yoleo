import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { SegmentedControlOptionController } from './segmented_control_option_controller.js'

/**
 * A row of two to five buttons joined in one ink box, of which exactly one is
 * chosen: one choice from a short set, applied at once, never with Save. As
 * in Primer, it is a list of buttons and the chosen one carries
 * `aria-current="true"`; Tab moves through them and Enter or Space chooses.
 * The group is named by `aria-labelledby` (a visible label) or `aria-label`.
 *
 * The control owns the choice: pressing another option moves the ink fill at
 * once and dispatches `change` with its value, for the caller to apply.
 * Every text is the caller's, translated, and short (one or two words): the
 * control never wraps.
 *
 * @example
 * html`
 *   <span id="appearance-label">Appearance</span>
 *   ${SegmentedControl.render({
 *     values: { selected: prefs.appearance },
 *     slots: {
 *       options: [
 *         { values: { value: 'browser' }, slots: { default: 'Browser' } },
 *         { values: { value: 'light' }, slots: { default: 'Light' } },
 *         { values: { value: 'dark' }, slots: { default: 'Dark' } }
 *       ]
 *     },
 *     aria: { labelledby: 'appearance-label' },
 *     actions: { change: this.boundMethodToChildComponent('applyAppearance') }   // event.detail.value: 'light'
 *   })}`
 */
export class SegmentedControlController extends BaseComponent {
  static {
    this.defaultTag('ul', { allowed: ['ul'] })
    this.classes('tw:inline-flex tw:m-0 tw:p-0 tw:list-none tw:border tw:border-edge tw:bg-surface tw:shadow-hard')
    this.value('selected', StimulusValueTypes.String)
    this.rendersMany('options', { component: SegmentedControlOptionController, required: true })
    this.actions({ change: 'yo-common--segmented-control:change' })

    this.validates('mustHaveTwoToFiveOptions', 'mustBeNamed')
  }

  /**
   * Primer's limit: fewer than two is no choice, more than five no longer reads at a glance.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveTwoToFiveOptions ({ slots }) {
    return slots.options.length >= 2 && slots.options.length <= 5
  }

  /**
   * The group must have a name: a visible label it points to, or its own.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustBeNamed ({ aria }) {
    return Boolean(aria?.labelledby || aria?.label)
  }

  static template () {
    // Every option learns the chosen value and reports presses to choose(). Options keep no state of
    // their own, so lit reusing them by position needs no repeat().
    return html`${this.slots.options.map(option => option.render({
      values: { selected: this.selected },
      actions: { choose: this.boundMethodToChildComponent('choose') }
    }))}`
  }

  /**
   * An option's choose: moves the ink fill to it at once, then tells the caller.
   *
   * @param {CustomEvent<{ value: string }>} event
   */
  choose ({ detail: { value } }) {
    this.selectedValue = value
    this.dispatch('change', { detail: { value } })
  }

  /** The change action's own method, before the caller's: nothing to do, the caller applies the choice. */
  change () {}
}
