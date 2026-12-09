import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { CounterController } from './counter_controller.js'
import { IconController } from './icon_controller.js'
import { SpinnerController } from './spinner_controller.js'
import { TooltipController } from './tooltip_controller.js'

/** The bubble sits inside the button, so it would inherit its pointer cursor, though a click on it does nothing. */
export const TOOLTIP_CURSOR = 'tw:cursor-default'

// Button's look, exported so IconButton, which can't extend Button (its label slot is required), shares it.

/** A press moves the button 2px, onto its shadow when it has one; an inactive button doesn't move. */
export const BUTTON_CLASSES = 'tw:inline-flex tw:items-center tw:whitespace-nowrap tw:select-none tw:cursor-pointer ' +
  'tw:font-ui tw:font-semibold tw:leading-none tw:no-underline tw:border ' +
  'tw:focus-visible:outline tw:not-data-[variant=danger]:focus-visible:outline-edge tw:focus-visible:outline-offset-0 ' +
  'tw:not-data-[inactive=true]:active:translate-x-0.5 tw:not-data-[inactive=true]:active:translate-y-0.5'

/**
 * Filled buttons draw a 1px inner line in their text colour on focus, so the bolder edge shows on the fill.
 * Invisible ones, with no shadow to press onto, fill one step darker while pressed than on hover.
 */
export const BUTTON_VARIANTS = {
  default: 'tw:bg-surface tw:text-ink tw:border-edge',
  primary: 'tw:bg-ink tw:text-on-ink tw:border-edge ' +
    'tw:not-data-[inactive=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--yo-on-ink),4px_4px_0_var(--yo-shadow)]',
  danger: 'tw:bg-danger tw:text-danger-on tw:border-danger tw:focus-visible:outline-danger ' +
    'tw:not-data-[inactive=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--yo-danger-on),4px_4px_0_var(--yo-shadow)]',
  invisible: 'tw:bg-transparent tw:text-ink tw:border-transparent ' +
    'tw:not-data-[inactive=true]:hover:not-active:bg-sunk tw:not-data-[inactive=true]:active:bg-track ' +
    'tw:not-data-[inactive=true]:focus-visible:border-edge'
}

/**
 * The minimum width equals the height, so a one-letter label still meets WCAG 2.2's 24px target size.
 * The hard shadow goes by size, never on invisible or inactive buttons.
 */
export const BUTTON_SIZES = {
  small: 'tw:h-7.5 tw:min-w-7.5 tw:px-2.5 tw:gap-1.5 tw:text-[13px] ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard-sm ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:active:shadow-hard-press-sm',
  medium: 'tw:h-9.5 tw:min-w-9.5 tw:px-3.5 tw:gap-2 tw:text-sm ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:active:shadow-hard-press',
  large: 'tw:h-11 tw:min-w-11 tw:px-4.5 tw:gap-2 tw:text-[15px] ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:shadow-hard ' +
    'tw:not-data-[variant=invisible]:not-data-[inactive=true]:active:shadow-hard-press'
}

/** Prefixed, so it wins over the base cursor. */
export const BUTTON_LOADING = { false: '', true: 'tw:data-[loading=true]:cursor-progress' }

/** Inactive replaces the variant's colours: behind its own data attribute, so it wins over their plain classes. */
export const BUTTON_INACTIVE = {
  false: '',
  true: 'tw:data-[inactive=true]:bg-page tw:data-[inactive=true]:text-hint tw:data-[inactive=true]:border-line ' +
    'tw:data-[inactive=true]:cursor-not-allowed'
}

/**
 * The button that starts an action: a real `<button type="button">`, or an
 * `<a>` that looks like one when it goes somewhere. A label, with an icon
 * before or after it, a count, the chevron of a menu or picker, and an
 * optional tooltip that describes it.
 *
 * Inactive and loading buttons stay in the Tab order (`aria-disabled`, never
 * `disabled`) and ignore presses, so the caller's action never runs.
 *
 * @example
 * Button.render({
 *   variant: 'primary', size: 'large', block: true,
 *   slots: { default: 'Download to reMarkable', leadingVisual: { values: { name: 'download' } } },
 *   actions: { press: this.boundMethodToChildComponent('start') }
 * })
 * Button.render({ tag: 'a', attributes: { href: sourceUrl }, slots: { default: 'Open the source link' } })
 * Button.render({ values: { count: 3 }, trailingAction: true, aria: { haspopup: 'menu', expanded: false }, slots: { default: 'Filter' } })
 */
export class ButtonController extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button', 'a'] })
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })

    this.classes(BUTTON_CLASSES)
    this.variants('variant', BUTTON_VARIANTS, { default: 'default' })
    this.variants('size', BUTTON_SIZES, { default: 'medium' })
    this.variants('alignContent', { center: 'tw:justify-center', start: 'tw:justify-start' }, { default: 'center' })
    // prefixed, so it wins over the base inline-flex
    this.variants('block', { false: '', true: 'tw:data-[block=true]:flex tw:w-full' }, { default: false })
    // the chevron is drawn in the template
    this.variants('trailingAction', { false: '', true: '' }, { default: false })
    this.variants('loading', BUTTON_LOADING, { default: false })
    this.variants('inactive', BUTTON_INACTIVE, { default: false })

    this.value('count', StimulusValueTypes.Number)
    this.value('loadingAnnouncement', StimulusValueTypes.String, { default: '' })

    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: IconController })
    this.rendersOne('trailingVisual', { component: IconController })
    this.rendersOne('tooltip', { component: TooltipController })

    this.aria({
      disabled: ({ inactive, loading }) => (inactive || loading) || null,
      // the tooltip's bubble, built from the element's id: the caller's or the generated one
      describedby: ({ id, slots }) => (slots.tooltip ? `${id}-tooltip-bubble` : null)
    })
    this.actions({ press: 'click' })

    this.validates('linkMustHaveAnHref', 'linkCannotBeInactiveOrLoading', 'inactiveCannotBeLoading')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static linkMustHaveAnHref ({ tag, attributes }) {
    return tag !== 'a' || Boolean(attributes?.href)
  }

  /**
   * A link always goes somewhere: one that does nothing is a button.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static linkCannotBeInactiveOrLoading ({ tag, inactive, loading }) {
    return tag !== 'a' || !(inactive || loading)
  }

  /**
   * A loading button is already unavailable.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static inactiveCannotBeLoading ({ inactive, loading }) {
    return !(inactive && loading)
  }

  static template () {
    // a count on a primary button is inverse, so it shows on the ink fill
    const count = this.count > 0 &&
      CounterController.render({ variant: this.variant === 'primary' ? 'inverse' : 'default', values: { count: this.count } })
    const action = this.trailingAction && this.htmlTag('span', {
      classes: ['tw:inline-flex tw:items-center tw:self-stretch tw:pl-2 tw:ml-0.5 tw:border-l tw:border-current',
        { 'tw:ml-auto': this.alignContent === 'start' }]
    })
    // The live region is always there, empty at rest, so screen readers announce the words when loading starts.
    return html`
      ${this.loading ? SpinnerController.render() : this.slots.leadingVisual ?? nothing}
      <span>${this.slots.default}</span>
      ${this.slots.trailingVisual ?? nothing}
      ${count || nothing}
      ${action ? action.render(IconController.render({ values: { name: 'chevron-down' } })) : nothing}
      <span class="tw:sr-only" aria-live="polite">${this.loading ? this.loadingAnnouncement : nothing}</span>
      ${this.slots.tooltip?.render({ id: `${this.id}-tooltip`, classes: TOOLTIP_CURSOR }) ?? nothing}`
  }

  /**
   * The press action's own method, before the caller's: an inactive or
   * loading button stops the click there. So does a click on its tooltip,
   * whose bubble sits inside the button's element.
   *
   * @param {MouseEvent} event
   */
  press (event) {
    stopUnavailablePress(this, event)
  }
}

/**
 * Stops a press on an inactive or loading button, or a click on its
 * tooltip, before the caller's methods run: shared with IconButton.
 *
 * @param {ButtonController | import('./icon_button_controller.js').IconButtonController} button the live component
 * @param {MouseEvent} event
 */
export function stopUnavailablePress (button, event) {
  if (button.inactiveValue || button.loadingValue || button.element.contains(event.target.closest('[role="tooltip"]'))) {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
}
