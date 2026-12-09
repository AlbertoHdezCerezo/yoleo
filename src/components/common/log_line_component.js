import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'

/** The tones whose message leads with the alert icon. */
const ALERT_TONES = ['attention', 'danger']

/**
 * One line of a Log: an `<li>` with the time in a 60px column, then the
 * message. The time is a `<time>`, its `datetime` the line's moment, its text
 * the time as the caller formatted it, muted and in tabular figures so the
 * column lines up. The tone colours the message: plain, muted for a line
 * about work still going ("40.0 of 62.4 MB sent…"), success, and attention
 * and danger, semibold and led by the alert icon. The icon is hidden from
 * screen readers: the words say what is wrong. Only ever used through Log's
 * `lines` slot. Every word comes from the caller.
 *
 * @example
 * // through Log's lines slot
 * Log.render({ slots: { lines: [{ tone: 'danger', values: { datetime: '2026-12-06T10:48:31' }, slots: { time: '10:48:31', default: reason } }] } })
 */
export class LogLineComponent extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    this.classes('tw:grid tw:grid-cols-[60px_minmax(0,1fr)] tw:gap-x-2.5')
    // the message inherits the colour and weight; the time sets its own
    this.variants('tone', {
      plain: 'tw:text-ink',
      muted: 'tw:text-ink-muted',
      success: 'tw:text-success tw:font-semibold',
      attention: 'tw:text-attention tw:font-semibold',
      danger: 'tw:text-danger tw:font-semibold'
    }, { default: 'plain' })
    this.value('datetime', StimulusValueTypes.String, { default: '' })
    this.rendersOne('time', { required: true })
    this.rendersOne('default', { required: true })
    this.validates('lineMustHaveADatetime')
  }

  /**
   * Every line happened at a moment, which its `<time>` gives machine-readable.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static lineMustHaveADatetime ({ datetime }) {
    return datetime !== ''
  }

  /**
   * The time, then the message, led by the alert icon in attention and
   * danger, 1px lower to sit on the first line.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const icon = ALERT_TONES.includes(this.tone)
      ? IconComponent.render({ values: { name: 'alert' }, classes: { 'tw:shrink-0': true, 'tw:mt-px': true } })
      : nothing
    return html`
      <time datetime=${this.datetime} class="tw:text-ink-muted tw:font-normal tw:tabular-nums">${this.slots.time.render()}</time>
      <span class="tw:min-w-0 tw:flex tw:items-start tw:gap-1.5 tw:[overflow-wrap:anywhere]">${icon}<span>${this.slots.default.render()}</span></span>`
  }
}
