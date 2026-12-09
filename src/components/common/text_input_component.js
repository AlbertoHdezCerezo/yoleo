import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { IconButtonComponent } from './icon_button_component.js'

// The <input>'s look, one string per option. The element is the wrap; the look sits behind its data attributes,
// through the named group, so `:focus-visible` styles the element that has focus. Select (#68) reuses BOX, SIZE and
// STATES. Where two states set one property they exclude each other.

/** The box, shared by every size; the outline colour only shows with the focus outline. */
export const BOX = 'tw:w-full tw:min-w-0 tw:bg-surface tw:text-ink tw:border tw:border-edge tw:font-ui tw:appearance-none tw:text-ellipsis ' +
  'tw:placeholder:text-hint tw:outline-offset-0 tw:outline-edge tw:focus-visible:outline ' +
  // Chrome's own clear "×" and search styling, which Firefox doesn't draw (LF-3)
  'tw:[&::-webkit-search-cancel-button]:appearance-none tw:[&::-webkit-search-decoration]:appearance-none'

/** Medium plain, small and large behind data-size; the left padding makes room for a leading visual. */
export const SIZE = 'tw:h-9.5 tw:text-sm tw:pl-3 ' +
  'tw:group-data-[size=small]/text-input:h-7.5 tw:group-data-[size=small]/text-input:text-[13px] ' +
  'tw:group-data-[size=small]/text-input:not-data-[leading=true]:pl-2.5 ' +
  'tw:group-data-[size=large]/text-input:h-11 tw:group-data-[size=large]/text-input:text-base ' +
  'tw:group-data-[size=large]/text-input:not-data-[leading=true]:pl-3.5 ' +
  'tw:data-[leading=true]:pl-9'

/** The right padding, with room for a trailing visual or action (Select has its own, for the chevron). */
const RIGHT = 'tw:pr-3 ' +
  'tw:group-data-[size=small]/text-input:not-data-[trailing=true]:pr-2.5 ' +
  'tw:group-data-[size=large]/text-input:not-data-[trailing=true]:pr-3.5 ' +
  'tw:data-[trailing=true]:pr-10'

export const STATES =
  // invalid: the red edge and the red focus outline (never with inactive)
  'tw:group-data-[invalid=true]/text-input:border-danger tw:group-data-[invalid=true]/text-input:outline-danger ' +
  // read-only: page fill, gray edge (an inactive field has its own; an invalid one keeps its red edge)
  'tw:group-data-[inactive=false]/text-input:group-data-[readonly=true]/text-input:bg-page ' +
  'tw:group-data-[inactive=false]/text-input:group-data-[invalid=false]/text-input:group-data-[readonly=true]/text-input:border-line ' +
  // inactive
  'tw:group-data-[inactive=true]/text-input:bg-page tw:group-data-[inactive=true]/text-input:text-hint ' +
  'tw:group-data-[inactive=true]/text-input:border-line tw:group-data-[inactive=true]/text-input:cursor-not-allowed'

/** Editable in place: no box at rest, a dashed line under the text; hover, focus and invalid exclude each other. */
const IN_PLACE = 'tw:w-full tw:min-w-0 tw:h-8 tw:pl-2 tw:pr-8 tw:bg-transparent tw:text-ink tw:font-content tw:text-[14px] tw:text-ellipsis ' +
  'tw:appearance-none tw:placeholder:text-hint ' +
  'tw:border tw:border-dashed tw:border-x-transparent tw:border-t-transparent tw:border-b-line ' +
  'tw:outline-offset-0 tw:outline-edge tw:focus-visible:outline ' +
  'tw:group-data-[invalid=false]/text-input:not-focus-visible:hover:border-solid ' +
  'tw:group-data-[invalid=false]/text-input:not-focus-visible:hover:border-line ' +
  'tw:group-data-[invalid=false]/text-input:focus-visible:border-solid tw:group-data-[invalid=false]/text-input:focus-visible:border-edge ' +
  'tw:group-data-[invalid=true]/text-input:border-solid tw:group-data-[invalid=true]/text-input:border-danger ' +
  'tw:group-data-[invalid=true]/text-input:outline-danger ' +
  'tw:group-data-[inactive=true]/text-input:text-hint tw:group-data-[inactive=true]/text-input:cursor-not-allowed'

/** A visual sits on the input, out of the pointer's way, so a click on it reaches the input. */
const VISUAL = 'tw:absolute tw:text-ink-muted tw:pointer-events-none'

/** The trailing action, inside the right edge; in a small field, as high as the field is, it keeps 1px of edge above and below. */
const ACTION = 'tw:absolute tw:right-1 tw:group-data-[size=small]/text-input:max-h-7'

/**
 * A one-line text field with the ink edge of anything you can touch: three
 * sizes, a leading visual (the search or link icon), a trailing visual or a
 * trailing action (an invisible IconButton, e.g. Clear), and the states
 * invalid, inactive and read-only. The `inPlace` variant draws YoLeo's name
 * field, editable in place: text over a dashed line at rest, with a pencil.
 *
 * Always named: by `label` (its `aria-label`), or by a `<label for>`
 * pointing at `inputId` (FormControl, #71). The input is uncontrolled while
 * typing: the caller's `value` is its starting value, and a new `value`
 * replaces what is in it; the view keeps `value` in step through `input`.
 *
 * @example
 * TextInput.render({
 *   size: 'small',
 *   values: { type: 'search', label: 'Search downloads', placeholder: 'Search downloads', value: this.query },
 *   slots: { leadingVisual: { values: { name: 'search' } } },
 *   actions: { input: this.boundMethodToChildComponent('search') }
 * })
 */
export class TextInputComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:group/text-input tw:relative tw:flex tw:items-center tw:w-full tw:min-w-0')
    // the look goes on the <input>, behind these data attributes (the strings above)
    this.variants('variant', { default: '', inPlace: '' }, { default: 'default' })
    this.variants('size', { small: '', medium: '', large: '' }, { default: 'medium' })
    this.variants('invalid', { false: '', true: '' }, { default: false })
    this.variants('inactive', { false: '', true: '' }, { default: false })
    this.variants('readonly', { false: '', true: '' }, { default: false })
    // `password` comes back with encryption (SE-1 – SE-3)
    this.value('type', StimulusValueTypes.String, { default: 'text', in: ['text', 'search', 'url'] })
    this.value('value', StimulusValueTypes.String, { default: '' })
    this.value('placeholder', StimulusValueTypes.String, { default: '' })
    this.value('label', StimulusValueTypes.String, { default: '' })
    // 'none' writes no attribute (the keyboard for the type), not HTML's inputmode="none", which hides it
    this.value('inputmode', StimulusValueTypes.String, { default: 'none', in: ['none', 'numeric'] })
    this.value('required', StimulusValueTypes.Boolean)
    this.value('inputId', StimulusValueTypes.String, { default: '' })
    this.value('describedby', StimulusValueTypes.String, { default: '' })
    this.rendersOne('leadingVisual', { component: IconComponent })
    this.rendersOne('trailingVisual', { component: IconComponent })
    this.rendersOne('trailingAction', { component: IconButtonComponent })
    this.target('input')
    this.actions({ input: 'input', change: 'change', leave: 'focusout' })

    this.validates('mustHaveALabelOrAnInputId', 'inactiveCannotBeInvalid', 'trailingVisualCannotHaveATrailingAction',
      'inPlaceHasNoSizeOrVisuals')
  }

  /**
   * Named by its own `label`, or by a `<label for>` pointing at `inputId`
   * (FormControl, #71).
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveALabelOrAnInputId ({ label, inputId }) {
    return Boolean(label || inputId)
  }

  /**
   * An inactive field can't be changed, so it can't be wrong either.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static inactiveCannotBeInvalid ({ inactive, invalid }) {
    return !(inactive && invalid)
  }

  /**
   * Both sit inside the right edge; Primer advises one or the other.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static trailingVisualCannotHaveATrailingAction ({ slots }) {
    return !(slots.trailingVisual.hasContent && slots.trailingAction.hasContent)
  }

  /**
   * The name editable in place has one size and draws its own pencil. `size`
   * is read with its default filled in, so the rule sees a size other than
   * medium.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static inPlaceHasNoSizeOrVisuals ({ variant, size, slots }) {
    return variant !== 'inPlace' ||
      (size === 'medium' && !slots.leadingVisual.hasContent && !slots.trailingVisual.hasContent && !slots.trailingAction.hasContent)
  }

  static template () {
    const inPlace = this.variant === 'inPlace'
    const input = this.htmlTag('input', {
      id: this.inputId || null,
      attributes: {
        type: this.type,
        // the starting value only: valueValueChanged sets a new one
        value: this.value,
        placeholder: this.placeholder || null,
        inputmode: this.inputmode === 'none' ? null : this.inputmode,
        autocomplete: 'off',
        readonly: this.readonly || this.inactive
      },
      aria: {
        label: this.label || null,
        invalid: this.invalid || null,
        disabled: this.inactive || null,
        required: this.required || null,
        describedby: this.describedby || null
      },
      // room for the visuals
      data: { leading: this.slots.leadingVisual.hasContent, trailing: this.slots.trailingVisual.hasContent || this.slots.trailingAction.hasContent },
      classes: inPlace ? IN_PLACE : `${BOX} ${SIZE} ${RIGHT} ${STATES}`,
      stimulus: [this.stimulus.target('input')]
    })
    return html`
      ${input.render()}
      ${this.slots.leadingVisual.render({ classes: `${VISUAL} tw:left-3` })}
      ${this.slots.trailingVisual.render({ classes: `${VISUAL} tw:right-3` })}
      ${inPlace ? IconComponent.render({ values: { name: 'pencil' }, classes: `${VISUAL} tw:right-2` }) : nothing}
      ${this.slots.trailingAction.render({ variant: 'invisible', size: 'small', inactive: this.inactive, classes: ACTION })}`
  }

  /**
   * A new `value` from the caller replaces what is in the input; the same one
   * keeps what the user typed, and the caret.
   *
   * @param {string} value
   */
  valueValueChanged (value) {
    if (this.inputTarget.value !== value) this.inputTarget.value = value
  }

  /** The `input` action's own method: nothing to do before the caller's. */
  input () {}

  /** The `change` action's own method: nothing to do before the caller's. */
  change () {}

  /** The `leave` action's own method: nothing to do before the caller's. */
  leave () {}
}
