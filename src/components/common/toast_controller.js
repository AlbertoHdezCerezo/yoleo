import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconController } from './icon_controller.js'
import { IconButtonController } from './icon_button_controller.js'

/** How long a toast stays before it leaves by itself, by `duration`, in ms. */
const DURATIONS = { short: 6000, long: 10000 }
/** The `duration` of a toast that stays until it is dismissed. */
const UNTIL_DISMISSED = 'none'

/** The icon of each variant: its shape says what kind of message it is, so colour is never alone. */
const ICONS = { default: 'info', success: 'check', attention: 'alert', danger: 'no-access' }

/** What each event on the box holds the countdown for: the pointer over it, or focus inside it. */
const HOLDS = { pointerenter: 'pointer', pointerleave: 'pointer', focusin: 'focus', focusout: 'focus' }

// The icon's colour by variant, behind the Toast's data-variant: default keeps the box's ink.
const ICON_COLOURS = 'tw:group-data-[variant=success]/toast:text-success tw:group-data-[variant=attention]/toast:text-attention ' +
  'tw:group-data-[variant=danger]/toast:text-danger'
// The box's edge in the same colour, and a faint wash of it over the surface (a gradient image, so the box stays
// opaque over the list), so the toast stands out from the view under it. Default keeps the ink edge.
const BOX_COLOURS = 'tw:bg-linear-to-r ' +
  'tw:group-data-[variant=success]/toast:border-success tw:group-data-[variant=success]/toast:from-success/8 tw:group-data-[variant=success]/toast:to-success/8 ' +
  'tw:group-data-[variant=attention]/toast:border-attention tw:group-data-[variant=attention]/toast:from-attention/8 tw:group-data-[variant=attention]/toast:to-attention/8 ' +
  'tw:group-data-[variant=danger]/toast:border-danger tw:group-data-[variant=danger]/toast:from-danger/8 tw:group-data-[variant=danger]/toast:to-danger/8'

/**
 * Time that runs out once, and can be paused and resumed with the time
 * that was left.
 */
class Countdown {
  /** @type {number} ms left */
  #remaining
  /** @type {() => void} */
  #onEnd
  /** @type {number | undefined} when it last started running */
  #startedAt
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer

  /**
   * @param {number} duration in ms
   * @param {() => void} onEnd called once the time has run out
   */
  constructor (duration, onEnd) {
    this.#remaining = duration
    this.#onEnd = onEnd
  }

  /** Starts it, or resumes it with the time that was left. */
  run () {
    if (this.#timer !== undefined) return
    this.#startedAt = Date.now()
    this.#timer = setTimeout(this.#onEnd, this.#remaining)
  }

  /** Stops it, keeping the time that was left. */
  pause () {
    if (this.#timer === undefined) return
    this.stop()
    this.#remaining -= Date.now() - this.#startedAt
  }

  /** Stops it for good, or until run() starts it again with the time that was left. */
  stop () {
    clearTimeout(this.#timer)
    this.#timer = undefined
  }
}

/**
 * A short message that floats at the bottom of a view after an action: an
 * icon coloured by the variant and one sentence. A view renders one Toast,
 * always, inside its content area (the positioned element that holds the
 * list), empty at rest, and sets its `message` when it has something to say.
 *
 * Its element is a polite live region (`role="status"`), there from the
 * start, so every message is announced without moving focus. A message
 * leaves by itself after `duration` (paused while the pointer is over it,
 * focus is inside it or the page is hidden), so it may only repeat what can
 * be found elsewhere (WCAG 2.2.1). Danger toasts, and `duration: 'none'`,
 * stay until their dismiss button is pressed. Either way it fires `hide`,
 * with `detail: { reason: 'timeout' | 'dismiss', hadFocus }`, and the view
 * forgets its message. Focus on the dismiss button goes back to the element
 * that had it when the toast appeared; when it can't, `hadFocus` is true and
 * the view places it.
 *
 * @example
 * // in the view's template: empty at rest
 * Toast.render({
 *   variant: this.toastVariant,
 *   values: { message: this.toastMessage, dismissLabel: 'Dismiss' },
 *   actions: { hide: this.boundMethodToChildComponent('clearToast') }
 * })
 */
export class ToastController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // the region: across the bottom of the view's content area; only the box catches clicks
    this.classes('tw:group/toast tw:absolute tw:inset-x-0 tw:bottom-5 tw:z-10 tw:flex tw:justify-center tw:px-6 tw:pointer-events-none')
    this.attribute({ role: 'status' })
    // the icon's and the box's colours sit behind data-variant (ICON_COLOURS, BOX_COLOURS)
    this.variants('variant', { default: '', success: '', attention: '', danger: '' }, { default: 'default' })
    this.value('message', StimulusValueTypes.String, { default: '' })
    this.value('duration', StimulusValueTypes.String, { default: 'short', in: [...Object.keys(DURATIONS), UNTIL_DISMISSED] })
    this.value('dismissLabel', StimulusValueTypes.String, { default: '' })
    this.target('box')
    this.actions({ hide: 'yo-common--toast:hide' })
    this.validates('toastThatStaysMustHaveADismissLabel')
  }

  /**
   * A danger toast, or one with `duration: 'none'`, stays until it is
   * dismissed (the APG: an alert never leaves by itself).
   *
   * @param {{ variant: string, duration: string }} options
   * @returns {boolean}
   */
  static #stays ({ variant, duration }) {
    return variant === 'danger' || duration === UNTIL_DISMISSED
  }

  /**
   * A toast that stays has a dismiss button, which needs a name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static toastThatStaysMustHaveADismissLabel (renderArguments) {
    return !ToastController.#stays(renderArguments) || renderArguments.dismissLabel !== ''
  }

  /**
   * Nothing at rest; with a message, the box: the variant's icon, the
   * sentence, and the dismiss button when it stays.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult | typeof nothing}
   */
  static template () {
    if (!this.message) return nothing
    const box = this.htmlTag('div', {
      classes: 'tw:pointer-events-auto tw:inline-flex tw:items-center tw:gap-3 tw:min-w-72 tw:max-w-[420px] ' +
        `tw:pl-4 tw:pr-2 tw:py-2 tw:bg-surface tw:text-ink tw:border tw:border-edge ${BOX_COLOURS} tw:shadow-hard tw:font-ui tw:text-sm`,
      stimulus: [
        this.stimulus.target('box'),
        this.stimulus.action('pointerenter', 'pause'),
        this.stimulus.action('pointerleave', 'resume'),
        this.stimulus.action('focusin', 'pause'),
        this.stimulus.action('focusout', 'resume')
      ]
    })
    // Rendered only when it shows: IconButton refuses an empty label.
    const dismiss = () => IconButtonController.render({
      variant: 'invisible',
      size: 'small',
      values: { label: this.dismissLabel },
      slots: { icon: { values: { name: 'x' } } },
      actions: { press: this.boundMethodToChildComponent('requestHide') }
    })
    return box.render(html`
      ${IconController.render({ values: { name: ICONS[this.variant] }, classes: ICON_COLOURS })}
      <span class="tw:flex-1">${this.message}</span>
      ${ToastController.#stays(this) ? dismiss() : nothing}`)
  }

  /** @type {Countdown | undefined} the time left for the message showing, unless it stays */
  #countdown
  /** @type {Set<'pointer' | 'focus' | 'page'>} what pauses the countdown */
  #holds = new Set()
  /** @type {Element | undefined} focused when the message appeared, given focus back on dismiss */
  #focusBeforeToast

  // On the document: a component's actions can't listen there, and the page's visibility pauses the countdown.
  #pageVisibilityChanged = () => (document.hidden ? this.#hold('page') : this.#release('page'))

  connect () {
    document.addEventListener('visibilitychange', this.#pageVisibilityChanged)
    this.#pageVisibilityChanged()
  }

  // A toast moved in the page starts its time again: Stimulus reports its values again when it reconnects.
  disconnect () {
    document.removeEventListener('visibilitychange', this.#pageVisibilityChanged)
    this.#countdown?.stop()
    this.#countdown = undefined
  }

  /**
   * A new message replaces the one showing and starts its time again;
   * an empty one ends it. The box goes with it, and no pointerleave or
   * focusout says so, so its holds go too.
   *
   * @param {string} message
   */
  messageValueChanged (message) {
    if (!message) {
      this.#holds.delete('pointer')
      this.#holds.delete('focus')
    } else if (!this.element.contains(document.activeElement)) {
      this.#focusBeforeToast = document.activeElement === document.body ? undefined : document.activeElement ?? undefined
    }
    this.#startTime()
  }

  /** A toast that becomes danger stays; one that stops being danger starts its time. */
  variantValueChanged () {
    this.#startTime()
  }

  /** The new duration starts again. */
  durationValueChanged () {
    this.#startTime()
  }

  /**
   * The pointer entered the box, or focus moved into it.
   *
   * @param {Event} event
   */
  pause (event) {
    this.#hold(HOLDS[event.type])
  }

  /**
   * The pointer left the box, or focus left it.
   *
   * @param {Event} event
   */
  resume (event) {
    this.#release(HOLDS[event.type])
  }

  /** The dismiss button's press: the toast leaves, and fires its own `hide`. */
  requestHide () {
    this.#leave('dismiss')
  }

  /** The hide action's own method, before the caller's: the box goes, and the view's message can't bring it back. */
  hide () {
    this.#countdown?.stop()
    this.messageValue = ''
  }

  /**
   * Gives focus back when it was inside the toast, then fires `hide`.
   *
   * @param {'timeout' | 'dismiss'} reason
   */
  #leave (reason) {
    const hadFocus = this.element.contains(document.activeElement) && !this.#giveFocusBack()
    this.dispatch('hide', { detail: { reason, hadFocus } })
  }

  /** @returns {boolean} whether the element focused before the toast has focus again */
  #giveFocusBack () {
    const previous = this.#focusBeforeToast
    if (!previous?.isConnected) return false
    previous.focus()
    return document.activeElement === previous
  }

  /** @param {'pointer' | 'focus' | 'page'} hold */
  #hold (hold) {
    this.#holds.add(hold)
    this.#countdown?.pause()
  }

  /** @param {'pointer' | 'focus' | 'page'} hold */
  #release (hold) {
    this.#holds.delete(hold)
    this.#runUnlessHeld()
  }

  /** Drops the countdown and, for a message that leaves by itself, starts a new one. */
  #startTime () {
    this.#countdown?.stop()
    this.#countdown = undefined
    if (!this.messageValue || ToastController.#stays({ variant: this.variantValue, duration: this.durationValue })) return

    this.#countdown = new Countdown(DURATIONS[this.durationValue], () => this.#leave('timeout'))
    this.#runUnlessHeld()
  }

  #runUnlessHeld () {
    if (this.#holds.size === 0) this.#countdown?.run()
  }
}
