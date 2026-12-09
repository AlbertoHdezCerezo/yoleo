import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * An on/off switch for a setting that applies at once: a button with
 * `role="switch"`, a square track and knob, and the state in words before it
 * when the caller gives them. Its name is the setting's visible label, which
 * the caller shows and points to with `aria-labelledby`.
 *
 * The parent owns `checked`: pressing it only dispatches `change` with the
 * requested state, and the parent renders it again with that state.
 *
 * @example
 * Toggle.render({
 *   values: { checked: prefs.restartInterrupted, onText: 'On', offText: 'Off' },
 *   aria: { labelledby: 'restart-label' },
 *   actions: { change: this.boundMethodToChildComponent('saveRestartInterrupted') }   // event.detail.checked
 * })
 */
export class ToggleController extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button'] })
    this.attribute({ type: 'button', role: 'switch' })
    this.aria({
      checked: ({ checked }) => checked,
      disabled: ({ inactive }) => inactive || null
    })
    this.classes('tw:group tw:inline-flex tw:items-center tw:gap-2 tw:p-0 tw:bg-transparent tw:border-0 tw:cursor-pointer ' +
      'tw:font-ui tw:text-xs tw:leading-4 tw:font-semibold tw:text-ink tw:focus-visible:outline-none')
    this.variants('inactive', {
      false: '',
      true: 'tw:data-[inactive=true]:cursor-not-allowed tw:data-[inactive=true]:text-hint'
    }, { default: false })
    this.value('checked', StimulusValueTypes.Boolean, { default: false })
    this.value('onText', StimulusValueTypes.String, { default: '' })
    this.value('offText', StimulusValueTypes.String, { default: '' })
    this.actions({ press: 'click', change: 'yo-common--toggle:change' })

    this.validates('labelledbyMustBeGiven', 'onAndOffTextGoTogether')
  }

  /**
   * The switch's name is the setting's visible label, as in Primer.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelledbyMustBeGiven ({ aria }) {
    return Boolean(aria?.labelledby)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static onAndOffTextGoTogether ({ onText, offText }) {
    return Boolean(onText) === Boolean(offText)
  }

  static template () {
    // Off by default; on (aria-checked) and inactive (data-inactive) are read from the button through group.
    const track = this.htmlTag('span', {
      classes: 'tw:relative tw:inline-flex tw:items-center tw:shrink-0 tw:w-11 tw:h-6 tw:p-0.5 tw:border ' +
        'tw:bg-surface tw:border-edge ' +
        'tw:group-data-[inactive=false]:group-aria-checked:bg-ink ' +
        'tw:group-data-[inactive=true]:bg-page tw:group-data-[inactive=true]:border-line ' +
        'tw:group-focus-visible:outline tw:group-focus-visible:outline-edge tw:group-focus-visible:outline-offset-0'
    })
    // The knob's 9px transparent border covers its whole box: invisible over the fill, but forced colours
    // paint it CanvasText (GrayText inactive), so High Contrast still shows the knob and where it is.
    const knob = this.htmlTag('span', {
      classes: 'tw:block tw:size-4.5 tw:border-9 tw:border-transparent tw:group-data-[inactive=true]:forced-colors:border-[color:GrayText] ' +
        'tw:transition-transform tw:motion-reduce:transition-none ' +
        'tw:bg-ink-muted tw:group-data-[inactive=false]:group-aria-checked:bg-on-ink tw:group-data-[inactive=true]:bg-line ' +
        'tw:group-aria-checked:translate-x-5'
    })
    const words = this.checked ? this.onText : this.offText
    // The words repeat aria-checked, so screen readers skip them.
    return html`${words ? html`<span aria-hidden="true">${words}</span>` : nothing}${track.render(knob.render())}`
  }

  /**
   * The press action's own method, before the caller's: asks the parent for
   * the other state. Inactive, it stops the click there.
   *
   * @param {Event} event
   */
  press (event) {
    if (this.inactiveValue) {
      event.stopImmediatePropagation()
      return
    }
    this.dispatch('change', { detail: { checked: !this.checkedValue } })
  }

  /** The change action's own method, before the caller's: nothing to do, the parent decides. */
  change () {}
}
