import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { BUTTON_CLASSES, BUTTON_VARIANTS, TOOLTIP_CURSOR } from '../common/button_controller.js'
import Icon from '../common/icon_controller.js'
import Tooltip from '../common/tooltip_controller.js'

/**
 * Each state's dot colour, which forced colours replace with CanvasText. Checking blinks, and stays still
 * for those who ask for less motion.
 */
const DOT_LOOKS = {
  connected: 'tw:not-forced-colors:text-success',
  checking: 'tw:not-forced-colors:text-hint tw:animate-yo-blink tw:motion-reduce:animate-none',
  notConnected: 'tw:not-forced-colors:text-attention',
  noAccess: 'tw:not-forced-colors:text-danger'
}

/**
 * Each state's dot shape, in a 10 × 10 box, so the states differ without
 * colour too, and in forced colours, where the shape is all that is left:
 * a filled square, an outlined square, a triangle, and a square cut by a
 * diagonal (the no-access sign).
 */
const DOT_SHAPES = {
  connected: 'M0 0H10V10H0Z',
  checking: 'M0 0H10V10H0Z M2 2V8H8V2Z',
  notConnected: 'M5 0L10 10H0Z',
  noAccess: 'M0 1.5V10H8.5Z M1.5 0H10V8.5Z'
}

/** Where the tooltip opens in each placement: away from the rail's edge, below the top bar. */
const TOOLTIP_DIRECTION_BY_PLACEMENT = { rail: 'e', topBar: 's' }

/**
 * The tablet icon with a small dot that says whether the reMarkable cloud
 * answers: connected, checking, not connected or no access. Each state has
 * its own dot colour and shape, so it is never told by colour alone, and
 * the `label`, which the caller translates, says it in words: it names the
 * button and shows in its tooltip. Pressing it asks the view to check the
 * connection again; the view passes `checking` while it does, then the new
 * state. Nothing is announced from here when the state changes.
 *
 * It renders its own button rather than an IconButton: IconButton draws
 * only its Icon inside, with no place for the dot.
 *
 * @example
 * CloudStatusIndicator.render({
 *   placement: 'rail',
 *   values: { state: 'notConnected', label: 'reMarkable cloud: not connected' },
 *   actions: { check: this.boundMethodToChildComponent('checkConnection') }
 * })
 */
export default class CloudStatusIndicator extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button'] })
    this.attribute({ type: 'button' })

    // group: the dot's ring follows the button's hover and press fills
    this.classes(`${BUTTON_CLASSES} ${BUTTON_VARIANTS.invisible} tw:group tw:h-10 tw:justify-center`)
    this.variants('placement', { rail: 'tw:w-14', topBar: 'tw:w-10' }, { default: 'rail' })

    this.value('state', StimulusValueTypes.String, { default: 'connected', in: Object.keys(DOT_SHAPES) })
    this.value('label', StimulusValueTypes.String, { default: '' })

    this.aria({ labelledby: ({ id }) => `${id}-tooltip-bubble` })
    this.actions({ check: 'click' })

    this.validates('labelMustBeGiven')
  }

  /**
   * The state in words is the button's only name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  // The dot sits on the icon's top right corner; its ring, in the button's fill, keeps it apart from the
  // icon. Forced colours keep an SVG's own colours: the icon's muted colour gives way there, so it takes the
  // button's system colour, and the dot sets the system ones itself.
  static template () {
    return html`
      <span class="tw:relative tw:inline-flex">
        ${Icon.render({ classes: 'tw:not-forced-colors:text-ink-muted', values: { name: 'tablet' } })}
        <svg class="tw:absolute tw:-top-1 tw:-right-1.5 tw:size-2.5 tw:fill-current tw:ring-2 tw:not-forced-colors:ring-surface
                    tw:not-forced-colors:group-hover:group-not-active:ring-sunk tw:not-forced-colors:group-active:ring-track
                    tw:forced-colors:forced-color-adjust-none tw:forced-colors:text-[CanvasText] tw:forced-colors:ring-[Canvas]
                    ${DOT_LOOKS[this.state]}"
             viewBox="0 0 10 10" focusable="false" aria-hidden="true">
          <path d=${DOT_SHAPES[this.state]} fill-rule="evenodd"></path>
        </svg>
      </span>
      ${Tooltip.render({
        id: `${this.id}-tooltip`,
        classes: TOOLTIP_CURSOR,
        values: { type: 'label', direction: TOOLTIP_DIRECTION_BY_PLACEMENT[this.placement] },
        slots: { default: this.label }
      })}`
  }

  /**
   * The check action's own method, before the caller's: a click on the
   * tooltip, which sits inside the button, is not a press.
   *
   * @param {MouseEvent} event
   */
  check (event) {
    if (event.target.closest('[role="tooltip"]')) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
}
