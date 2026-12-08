import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { SpinnerComponent } from '../../../lib/ui_framework/components/spinner_component.js'

/** The states; while checking, a small SpinnerComponent shows in place of the dot. */
const STATES = ['connected', 'checking', 'notConnected', 'noAccess']

/** The dot's colour in each state that has one, which forced colours replace with CanvasText. */
const DOT_COLOURS = {
  connected: 'tw:not-forced-colors:text-success',
  notConnected: 'tw:not-forced-colors:text-attention',
  noAccess: 'tw:not-forced-colors:text-danger'
}

/**
 * The dot's shape in each state that has one, in a 10 × 10 box, so the
 * states differ without colour too, and in forced colours, where the shape
 * is all that is left: a filled square, a triangle, and a square cut by a
 * diagonal (the no-access sign).
 */
const DOT_SHAPES = {
  connected: 'M0 0H10V10H0Z',
  notConnected: 'M5 0L10 10H0Z',
  noAccess: 'M0 1.5V10H8.5Z M1.5 0H10V8.5Z'
}

/** Where the dot, or the spinner in its place, sits: on the tablet icon's top right corner. */
const CORNER = 'tw:absolute tw:-top-1 tw:-right-1.5'

/** Where the tooltip opens in each placement: away from the rail's edge, below the top bar. */
const TOOLTIP_DIRECTION_BY_PLACEMENT = { rail: 'e', topBar: 's' }

/**
 * The Button fills the indicator, its whole medium size giving way; group: the dot's halo follows the button's hover
 * and press fills. The span around its content is a flex box, so no line box moves the tablet off centre.
 */
const FILLING_BUTTON = { [BUTTON_SIZES.medium]: false, 'tw:group tw:size-full tw:[&>span]:flex': true }

/** The tablet's size in each placement: as large as the rail's section icons, or the top bar's. */
const ICON_SIZE_BY_PLACEMENT = { rail: 'large', topBar: 'medium' }

/**
 * The tablet icon with a small dot that says whether the reMarkable cloud
 * answers: connected, not connected or no access, each with its own dot
 * colour and shape, so it is never told by colour alone; while checking, a
 * small Spinner turns where the dot goes, so the tablet stays in view. The
 * `label`, which the caller translates, says the state in words: it names
 * the button and shows in its tooltip. Pressing it asks the view to check
 * the connection again; the view passes `checking` while it does, then the
 * new state. Nothing is announced from here when the state changes.
 *
 * The button is an invisible Button filling the indicator, with the tablet
 * and its mark in its default slot: IconButton draws only its Icon inside,
 * with no place for the mark.
 *
 * @example
 * CloudStatusIndicator.render({
 *   placement: 'rail',
 *   values: { state: 'notConnected', label: 'reMarkable cloud: not connected' },
 *   actions: { check: this.boundMethodToChildComponent('checkConnection') }
 * })
 */
export class CloudStatusIndicatorComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:inline-flex')
    // the rail's full width inside its border and as high as its items, or a square as high as the top bar
    this.variants('placement', { rail: 'tw:w-full tw:h-14', topBar: 'tw:size-10' }, { default: 'rail' })

    this.value('state', StimulusValueTypes.String, { default: 'connected', in: STATES })
    this.value('label', StimulusValueTypes.String, { default: '' })

    this.actions({ check: 'yo-layout--cloud-status-indicator:check' })

    this.validates('labelMustBeGiven')
  }

  /**
   * The state in words is the button's only name.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  /**
   * The invisible Button, named by its label tooltip rather than described
   * by it. Button ignores clicks on its tooltip.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const buttonId = `${this.id}-button`
    return ButtonComponent.render({
      id: buttonId,
      variant: 'invisible',
      classes: FILLING_BUTTON,
      aria: { labelledby: `${buttonId}-tooltip-bubble`, describedby: null },
      slots: {
        default: CloudStatusIndicatorComponent.tabletWithMark(this),
        tooltip: {
          values: { type: 'label', direction: TOOLTIP_DIRECTION_BY_PLACEMENT[this.placement] },
          slots: { default: this.label }
        }
      },
      actions: { press: this.boundMethodToChildComponent('requestCheck') }
    })
  }

  /**
   * The tablet icon with the state's mark on its top right corner: the dot,
   * or the spinner while checking. A 2px halo in the button's fill keeps
   * the mark apart from the icon and follows its shape, so it hides no more
   * of the icon than the mark needs. Forced colours keep an SVG's own
   * colours: the icon's muted colour gives way there, so it takes the
   * button's system colour.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static tabletWithMark ({ state, placement }) {
    return html`
      <span class="tw:relative tw:inline-flex">
        ${IconComponent.render({ size: ICON_SIZE_BY_PLACEMENT[placement], classes: 'tw:not-forced-colors:text-ink-muted', values: { name: 'tablet' } })}
        ${state === 'checking' ? CloudStatusIndicatorComponent.spinner() : CloudStatusIndicatorComponent.dot(state)}
      </span>`
  }

  /**
   * The state's dot, its halo drawn as the shape's stroke under its fill.
   * It sets the system colours itself in forced colours.
   *
   * @param {string} state
   * @returns {import('lit-html').TemplateResult}
   */
  static dot (state) {
    return html`
      <svg class="${CORNER} tw:size-2.5 tw:overflow-visible tw:fill-current
                  tw:[stroke-width:4] tw:[stroke-linejoin:round] tw:[paint-order:stroke] tw:not-forced-colors:stroke-surface
                  tw:not-forced-colors:group-hover:group-not-active:stroke-sunk tw:not-forced-colors:group-active:stroke-track
                  tw:forced-colors:forced-color-adjust-none tw:forced-colors:text-[CanvasText] tw:forced-colors:stroke-[Canvas]
                  ${DOT_COLOURS[state]}"
           viewBox="0 0 10 10" focusable="false" aria-hidden="true">
        <path d=${DOT_SHAPES[state]}></path>
      </svg>`
  }

  /**
   * The small Spinner in the dot's place, its halo drawn as an outline,
   * which follows the round ring. The Spinner sets its own system colours
   * in forced colours; the halo takes the background's.
   *
   * @returns {import('lit-html').TemplateResult}
   */
  static spinner () {
    return SpinnerComponent.render({
      size: 'small',
      classes: `${CORNER} tw:text-ink-muted tw:outline-2 tw:not-forced-colors:outline-surface
                tw:not-forced-colors:group-hover:group-not-active:outline-sunk tw:not-forced-colors:group-active:outline-track
                tw:forced-colors:outline-[Canvas]`
    })
  }

  /**
   * The button's press: fires the indicator's own `check` event, which the
   * `check` action listens to. While the view checks, a press would only
   * start the same check again, so it fires nothing.
   */
  requestCheck () {
    if (this.stateValue === 'checking') return
    this.dispatch('check')
  }

  /** The check action's own method, before the caller's: nothing to do, the view checks the connection. */
  check () {}
}
