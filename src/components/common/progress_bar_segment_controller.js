import { BaseComponent, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * One bar inside a ProgressBar's track: ink by default, or the colour of an
 * outcome in a batch. Only ever rendered by ProgressBar, through its
 * `segments` slot, which gives it the bar's `max`; so it is registered but
 * not exported by the Common index.
 *
 * Its width is `value` / `max`, set through the CSSOM rather than a style
 * attribute. While the track is paused, every segment turns muted.
 *
 * @example
 * ProgressBar.render({
 *   values: { value: 9, max: 12, label: 'Moving 12 documents', valueText: '8 moved, 1 failed, 3 to go' },
 *   slots: { segments: [{ variant: 'success', values: { value: 8 } }, { variant: 'danger', values: { value: 1 } }] }
 * })
 */
export default class ProgressBarSegment extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    // Ink; muted while the track is paused; a 2px gap after the first. Forced
    // colours would drop the fill, so there it keeps CanvasText, and the gap
    // takes Canvas so the segments stay apart whatever the system's theme.
    this.classes('tw:h-full tw:bg-ink tw:not-first:border-l-2 tw:not-forced-colors:not-first:border-surface ' +
      'tw:not-forced-colors:group-data-[paused=true]/progress-bar:bg-ink-muted ' +
      'tw:forced-colors:forced-color-adjust-none tw:forced-colors:bg-[CanvasText] tw:forced-colors:not-first:border-[Canvas]')
    // The state colours only while the track is not paused, so they never meet the muted fill.
    this.variants('variant', {
      default: '',
      success: 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-success',
      attention: 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-attention',
      danger: 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-danger'
    }, { default: 'default' })
    this.value('value', StimulusValueTypes.Number)
    // set by ProgressBar only
    this.value('max', StimulusValueTypes.Number, { default: 100 })

    this.validates('valueMustBeGiven')
  }

  /**
   * `values` is what the caller passed: `value` alone would read its default, 0.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static valueMustBeGiven ({ values }) {
    return values.value !== undefined
  }

  static template () {
    return nothing
  }

  valueValueChanged () {
    this.#setWidth()
  }

  maxValueChanged () {
    this.#setWidth()
  }

  /** The width, through the CSSOM: no style attribute in the rendered markup. */
  #setWidth () {
    this.element.style.width = `${(this.valueValue / this.maxValue) * 100}%`
  }
}
