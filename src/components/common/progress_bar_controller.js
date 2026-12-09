import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ProgressBarSegmentController } from './progress_bar_segment_controller.js'

/**
 * A flat ink bar on a gray track that shows how far a download or a batch
 * has gone. For a batch, `segments` draws one coloured bar per outcome
 * (succeeded, failed) side by side, and `valueText` says the same in words,
 * so colour is never the only cue.
 *
 * A passive indicator: not focusable and not a live region. `label` names
 * it with the words the view shows beside it; every text is the caller's,
 * translated and with its numbers formatted.
 *
 * @example
 * ProgressBar.render({ size: 'small', values: { value: 64, label: 'Sending' } })
 * ProgressBar.render({ indeterminate: true, values: { label: 'Waiting for its turn to send' } })
 * ProgressBar.render({
 *   size: 'large',
 *   values: { value: 9, max: 12, label: 'Moving 12 documents', valueText: '8 moved, 1 failed, 3 to go' },
 *   slots: { segments: [{ variant: 'success', values: { value: 8 } }, { variant: 'danger', values: { value: 1 } }] }
 * })
 */
export class ProgressBarController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div', 'span'] })
    this.attribute({ role: 'progressbar' })
    this.classes('tw:group/progress-bar tw:relative tw:flex tw:w-full tw:overflow-hidden tw:bg-track ' +
      'tw:forced-colors:border tw:forced-colors:border-[CanvasText]')
    this.variants('size', { small: 'tw:h-1', medium: 'tw:h-2', large: 'tw:h-3' }, { default: 'medium' })
    // Outlined replaces the size's height and the track's fill: behind its own
    // data attribute, so it wins over their plain classes.
    this.variants('outlined', {
      false: '',
      true: 'tw:data-[outlined=true]:h-2.5 tw:data-[outlined=true]:bg-surface tw:border tw:border-edge'
    }, { default: false })
    // The segments' muted fill sits behind data-paused.
    this.variants('paused', { false: '', true: '' }, { default: false })
    // One sliding bar, drawn by the template.
    this.variants('indeterminate', { false: '', true: '' }, { default: false })
    this.value('label', StimulusValueTypes.String)
    this.value('value', StimulusValueTypes.Number, { default: 0 })
    this.value('max', StimulusValueTypes.Number, { default: 100 })
    this.value('valueText', StimulusValueTypes.String, { default: '' })
    this.rendersMany('segments', { component: ProgressBarSegmentController })
    this.aria({
      label: ({ label }) => label,
      valuemin: ({ indeterminate }) => (indeterminate ? null : 0),
      valuemax: ({ indeterminate, max }) => (indeterminate ? null : max),
      // with segments, value is their sum
      valuenow: ({ indeterminate, value }) => (indeterminate ? null : value),
      valuetext: ({ valueText }) => valueText || null
    })

    this.validates('labelCannotBeEmpty', 'valueMustBeWithinZeroAndMax', 'segmentsMustHaveAValueText', 'outlinedOnlyWithMedium')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelCannotBeEmpty ({ label }) {
    return label.trim() !== ''
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static valueMustBeWithinZeroAndMax ({ value, max }) {
    return value >= 0 && value <= max
  }

  /**
   * Colours are never the only cue: a batch says its counts in words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static segmentsMustHaveAValueText ({ slots, valueText }) {
    return slots.segments.length === 0 || valueText !== ''
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static outlinedOnlyWithMedium ({ outlined, size }) {
    return !outlined || size === 'medium'
  }

  static template () {
    if (this.indeterminate) {
      return html`<span class="tw:h-full tw:w-2/5 tw:bg-ink tw:animate-yo-indeterminate tw:motion-reduce:[animation-duration:4s] tw:forced-colors:forced-color-adjust-none tw:forced-colors:bg-[CanvasText]"></span>`
    }
    if (this.slots.segments.length === 0) return ProgressBarSegmentController.render({ values: { value: this.value, max: this.max } })
    // Merged into every segment: its width is value / max. Segments keep no
    // state of their own, so lit reusing them by position needs no repeat().
    const max = { values: { max: this.max } }
    return html`${this.slots.segments.map(segment => segment.render(max))}`
  }
}
