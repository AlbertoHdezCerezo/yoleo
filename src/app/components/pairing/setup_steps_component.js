import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'

/** The board's 6px bar, in place of the small bar's 4px. */
const STEP_BAR_HEIGHT = { 'tw:h-1': false, 'tw:h-1.5': true }

/** A step not reached yet drops the segment's fill, so the gray track shows through. */
const STEP_NOT_REACHED = { 'tw:bg-ink': false, 'tw:forced-colors:bg-[CanvasText]': false }

/**
 * The top of the pairing wizard's card: where the user is. An eyebrow
 * ("Step 1 of 3 · Sign in") and, under it, a thin bar with one
 * segment per step, the steps reached in ink and the rest on the track.
 *
 * The eyebrow says the step in words; the bar says the same in colour, so
 * it is hidden from screen readers and nothing is read twice. Every word
 * comes from the caller, with its numbers formatted (CU-1).
 *
 * @example
 * // PairP3: the first step
 * SetupSteps.render({ values: { current: 1, total: 3, title: 'Step 1 of 3 · Sign in' } })
 */
export class SetupStepsComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-3')
    this.value('current', StimulusValueTypes.Number)
    this.value('total', StimulusValueTypes.Number)
    this.value('title', StimulusValueTypes.String)

    this.validates('currentMustBeWithinOneAndTotal')
  }

  /**
   * Steps count from 1, and the wizard has `total` of them.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static currentMustBeWithinOneAndTotal ({ current, total }) {
    return current >= 1 && current <= total
  }

  /**
   * The eyebrow, then the bar: `total` segments of one step each, the first
   * `current` filled.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const segments = Array.from({ length: this.total }, (_, index) => ({
      values: { value: 1 },
      classes: index < this.current ? {} : STEP_NOT_REACHED
    }))
    return html`
      ${EyebrowComponent.render({ tag: 'p', slots: { default: this.title } })}
      ${ProgressBarComponent.render({
        size: 'small',
        aria: { hidden: true },
        classes: STEP_BAR_HEIGHT,
        // hidden, so never announced: the label and value text are there for ProgressBar's own rules
        values: { value: this.current, max: this.total, label: this.title, valueText: this.title },
        slots: { segments }
      })}`
  }
}
