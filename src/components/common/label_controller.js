import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Icon from './icon_controller.js'
import Tooltip from './tooltip_controller.js'

/** The variants that stand for a state: tinted, and always with a leading icon. */
const STATES = ['success', 'attention', 'danger']
/** The variants a solid fill can't go with. */
const NEVER_SOLID = ['default', 'pending']

/**
 * A small box that names a quality of something: a format, a state, a
 * filter in use. Never clickable, so never a shadow. Its text carries the
 * meaning; the state variants (success, attention, danger) also need a
 * leading icon, so colour is never the only cue. Icons are drawn at 12px.
 *
 * With `removeLabel` it is a **token**, a filter in use: a remove button
 * named by those words (and showing them in a tooltip) fires `remove`.
 * The token disappears with the button that had focus, so the view that
 * removes the filter moves focus on: to the next token's remove button (the
 * previous one when it was the last), or to the Filter button when none is
 * left. A set of tokens goes in a list
 * (`<ul>`, one `<li>` each) with 8px between them.
 *
 * @example
 * Label.render({ slots: { default: 'PDF' } })
 *
 * @example
 * // a state: colour, a word and an icon, always together
 * Label.render({ variant: 'danger', solid: true, slots: { default: 'Failed', leadingVisual: { values: { name: 'no-access' } } } })
 *
 * @example
 * // a token: a filter in use, with its remove button
 * Label.render({
 *   size: 'small',
 *   values: { removeLabel: 'Remove filter: Failed' },
 *   slots: { default: 'Failed' },
 *   actions: { remove: this.boundMethodToChildComponent('removeFailedFilter') }
 * })
 */
export default class Label extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:inline-flex tw:items-center tw:whitespace-nowrap tw:border ' +
      'tw:font-ui tw:leading-none tw:font-semibold tw:tracking-[0.01em] tw:tabular-nums')
    this.variants('size', {
      small: 'tw:h-4.5 tw:px-1.25 tw:gap-0.75 tw:text-[11px]',
      medium: 'tw:h-5.5 tw:px-1.75 tw:gap-1 tw:text-xs',
      large: 'tw:h-6.5 tw:px-2.25 tw:gap-1.5 tw:text-[13px]'
    }, { default: 'medium' })
    // The solid fill depends on a second option, so it sits behind data-solid in each variant, where it wins
    // over the plain tint.
    this.variants('variant', {
      default: 'tw:border-line tw:bg-surface tw:text-ink-muted',
      emphasis: 'tw:border-edge tw:bg-surface tw:text-ink ' +
        'tw:data-[solid=true]:bg-ink tw:data-[solid=true]:text-on-ink',
      pending: 'tw:border-dashed tw:border-ink-muted tw:bg-transparent tw:text-ink-muted',
      success: 'tw:border-success tw:bg-success-tint tw:text-success ' +
        'tw:data-[solid=true]:bg-success tw:data-[solid=true]:text-success-on',
      attention: 'tw:border-attention tw:bg-attention-tint tw:text-attention ' +
        'tw:data-[solid=true]:bg-attention tw:data-[solid=true]:text-attention-on',
      danger: 'tw:border-danger tw:bg-danger-tint tw:text-danger ' +
        'tw:data-[solid=true]:bg-danger tw:data-[solid=true]:text-danger-on'
    }, { default: 'default' })
    // yes/no: writes data-solid; its look is in the variants above
    this.variants('solid', { false: '', true: '' }, { default: false })
    this.value('removeLabel', StimulusValueTypes.String, { default: '' })
    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: Icon })
    this.rendersOne('trailingVisual', { component: Icon })
    this.actions({ remove: 'yo-common--label:remove' })

    this.validates('solidOnlyWithEmphasisOrAState', 'statesHaveALeadingVisual', 'tokenCannotHaveATrailingVisual')
  }

  /**
   * A solid fill is for final states and the one thing in a row that matters most.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static solidOnlyWithEmphasisOrAState ({ solid, variant }) {
    return !solid || !NEVER_SOLID.includes(variant)
  }

  /**
   * Colour is never the only cue (WCAG 1.4.1): a state comes with an icon.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static statesHaveALeadingVisual ({ variant, slots }) {
    return !STATES.includes(variant) || Boolean(slots.leadingVisual)
  }

  /**
   * The remove button takes the trailing visual's place.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static tokenCannotHaveATrailingVisual ({ removeLabel, slots }) {
    return !removeLabel || !slots.trailingVisual
  }

  /**
   * @param {import('../../lib/ui_framework/component/slots.js').TypedSlot | undefined} icon a visual slot
   * @returns {unknown} the slot's Icon at the small size, whatever the caller passed
   */
  static smallIcon (icon) {
    return icon?.render({ size: 'small' }) ?? nothing
  }

  static template () {
    const { default: text, leadingVisual, trailingVisual } = this.slots
    const label = html`${Label.smallIcon(leadingVisual)}${text}${Label.smallIcon(trailingVisual)}`
    if (!this.removeLabel) return label

    // Named, like an icon-only button, by a label tooltip showing the same words. The button is the tooltip's
    // trigger, not its parent, so a click on the open bubble never reaches the button.
    const tooltipId = `${this.id}-remove-tooltip`
    const remove = this.htmlTag('button', {
      attributes: { type: 'button' },
      aria: { labelledby: `${tooltipId}-bubble` },
      classes: 'tw:inline-flex tw:items-center tw:justify-center tw:size-4 tw:-mr-1 tw:ml-0.5 tw:p-0 ' +
        'tw:border-0 tw:bg-transparent tw:text-current tw:cursor-pointer tw:hover:bg-sunk ' +
        'tw:focus-visible:outline-2 tw:focus-visible:outline-ink',
      stimulus: [this.stimulus.action('click', 'requestRemove')]
    })
    return html`${label}${Tooltip.render({
      id: tooltipId,
      values: { type: 'label' },
      slots: { trigger: remove.render(Icon.render({ size: 'small', values: { name: 'x' } })), default: this.removeLabel }
    })}`
  }

  /**
   * The remove button's click: fires Label's own `remove` event, which the
   * `remove` action listens to, so the caller's method runs for the button
   * and never for a click on the label's text.
   */
  requestRemove () {
    this.dispatch('remove')
  }

  /** The remove action's own method, before the caller's: nothing to do, the view removes the filter. */
  remove () {}
}
