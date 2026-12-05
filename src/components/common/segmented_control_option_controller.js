import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Icon from './icon_controller.js'

/**
 * One option of a SegmentedControl: an `<li>` holding a real
 * `<button type="button">` with a short label and, optionally, an icon before
 * it. Only ever used through SegmentedControl's `options` slot, which gives
 * it the control's `selected` value; so it is registered but not exported by
 * the Common index.
 *
 * The chosen option's button is `aria-current="true"` (ink fill, paper text),
 * the others `aria-current="false"`. Pressing one that is not chosen
 * dispatches `choose` with its value; the control decides.
 *
 * @example
 * // through SegmentedControl's options slot
 * SegmentedControl.render({
 *   values: { selected: 'list' },
 *   slots: { options: [{ values: { value: 'list' }, slots: { default: 'List', icon: { values: { name: 'list' } } } }, …] },
 *   aria: { label: 'View' }
 * })
 */
export default class SegmentedControlOption extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    // The joining line on every option but the first.
    this.classes('tw:flex tw:border-edge tw:not-first:border-l')
    this.value('value', StimulusValueTypes.String)
    // the control's choice, set by SegmentedControl only
    this.value('selected', StimulusValueTypes.String)
    this.rendersOne('default', { required: true })
    this.rendersOne('icon', { component: Icon })
    this.actions({ choose: 'yo-common--segmented-control-option:choose' })

    this.validates('mustHaveAValue')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveAValue ({ value }) {
    return value !== ''
  }

  static template () {
    // The same classes on every button: the chosen one's look sits behind aria-current, and hover and the
    // edge-coloured focus only apply to the others, so the two never meet.
    const button = this.htmlTag('button', {
      attributes: { type: 'button' },
      aria: { current: this.value === this.selected ? 'true' : 'false' },
      classes: 'tw:inline-flex tw:items-center tw:gap-1.5 tw:h-9 tw:px-3.5 tw:border-0 tw:font-ui tw:text-sm tw:cursor-pointer ' +
        'tw:bg-transparent tw:text-ink tw:font-medium ' +
        'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-3 ' +
        'tw:aria-[current=false]:hover:bg-sunk tw:aria-[current=false]:focus-visible:outline-edge ' +
        // the chosen option: ink fill, paper text, semibold; its focus outline in paper, visible on the fill
        'tw:aria-[current=true]:bg-ink tw:aria-[current=true]:text-on-ink tw:aria-[current=true]:font-semibold ' +
        'tw:aria-[current=true]:focus-visible:outline-on-ink',
      stimulus: [this.stimulus.action('click', 'requestChoose')]
    })
    return button.render(html`${this.slots.icon}<span>${this.slots.default}</span>`)
  }

  /** The button's click: asks the control to choose this option, unless it is already chosen. */
  requestChoose () {
    if (this.valueValue !== this.selectedValue) this.dispatch('choose', { detail: { value: this.valueValue } })
  }

  /** The choose action's own method, before the control's: nothing to do, requestChoose() dispatched it. */
  choose () {}
}
