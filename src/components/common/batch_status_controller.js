import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconButtonController } from './icon_button_controller.js'
import { ListItemDescriptionController } from './list_item_description_controller.js'
import { ProgressBarController } from './progress_bar_controller.js'
import { FLOATING_BOX_CLASSES, FLOATING_LAYER_CLASSES } from './selection_panel_controller.js'
import { SpinnerController } from './spinner_controller.js'
import { TextController } from './text_controller.js'

// The box's room and spacing by phase, behind the element's data-done: at least 288px while running, the width it
// is given up to 400px when done.
const RUNNING_BOX = 'tw:group-data-[done=false]/batch-status:min-w-72 tw:group-data-[done=false]/batch-status:gap-2 ' +
  'tw:group-data-[done=false]/batch-status:py-3'
const DONE_BOX = 'tw:group-data-[done=true]/batch-status:w-full tw:group-data-[done=true]/batch-status:max-w-100 ' +
  'tw:group-data-[done=true]/batch-status:gap-3 tw:group-data-[done=true]/batch-status:py-4'

// The box takes the focus from the view: the theme's ring instead of the browser's.
const FOCUS_RING = 'tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-edge'

/** The outcome bar's 6px, in place of the small bar's 4px. */
const OUTCOME_BAR_HEIGHT = { 'tw:h-1': false, 'tw:h-1.5': true }

/**
 * What the selection panel turns into once the user starts a batch (send
 * again, move, remove, change a folder), in every area that runs batches.
 * While it runs: a spinner, the title ("Sending again 2 of 3…"), the
 * percentage and a thin bar. When it is done: the title ("Sent again: 2 of
 * 3"), a bar split by outcome, one line per outcome and a Close button.
 * Every word and number comes from the caller, formatted (CU-1).
 *
 * It floats where SelectionPanel floats, with the same box, and the view
 * swaps one for the other. A status region inside the box, kept through
 * both phases and holding the title alone, announces the title when the
 * batch starts and when it ends; Close and the outcome lines stay out of
 * it, so they are not read again on every change. While running, the bar
 * is a progressbar and the percentage text is hidden from screen readers
 * (the bar says it); when done, the outcome bar is hidden, since the lines
 * say the same in words.
 *
 * The box has the id `${id}-box`, takes `tabindex="-1"` and is named by
 * the title, so the view can move the focus to it when it swaps it in.
 * Close dispatches `dismiss`; the view removes it and returns the focus to
 * its list. SelectionPanel doesn't come back: the batch ended select mode
 * when it started.
 *
 * @example
 * // running (Dp14)
 * BatchStatus.render({ values: { completed: 2, total: 3, title: 'Sending again 2 of 3…', percentText: '66%' } })
 *
 * // done (Dp15)
 * BatchStatus.render({
 *   done: true,
 *   values: { succeeded: 2, failed: 1, total: 3, title: 'Sent again: 2 of 3', closeLabel: 'Close' },
 *   slots: {
 *     outcomes: [
 *       StateLabel.forOutcome('succeeded').descriptionWith({ word: '2 queued', facts: 'Slides from the talk, Reading list for the seminar' }),
 *       StateLabel.forOutcome('failed').descriptionWith({ word: '1 couldn’t', facts: 'Quarterly letter, Q3: the website refused access (403)' })
 *     ]
 *   },
 *   actions: { dismiss: this.boundMethodToChildComponent('closeBatchStatus') }
 * })
 */
export class BatchStatusController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // the layer, as SelectionPanel's, with room at the sides for the box that fills it when done
    this.classes(`tw:group/batch-status ${FLOATING_LAYER_CLASSES} tw:px-6`)
    // the box's look by phase sits behind data-done (RUNNING_BOX, DONE_BOX)
    this.variants('done', { false: '', true: '' }, { default: false })

    this.value('title', StimulusValueTypes.String)
    this.value('completed', StimulusValueTypes.Number)
    this.value('total', StimulusValueTypes.Number)
    this.value('percentText', StimulusValueTypes.String)
    this.value('succeeded', StimulusValueTypes.Number)
    this.value('failed', StimulusValueTypes.Number)
    this.value('closeLabel', StimulusValueTypes.String)

    this.rendersMany('outcomes', { component: ListItemDescriptionController })
    this.actions({ dismiss: 'yo-common--batch-status:dismiss' })

    this.validates('titleCannotBeEmpty', 'runningNeedsCompletedAndTotal', 'doneNeedsCountsAndCloseLabel', 'doneNeedsAnOutcomeLine')
  }

  /**
   * What the box says and announces, in both phases.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static titleCannotBeEmpty ({ title }) {
    return title.trim() !== ''
  }

  /**
   * The bar's value and maximum. `values` is what the caller passed: the
   * counts alone would read their default, 0.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static runningNeedsCompletedAndTotal ({ done, values }) {
    return done || given(values, ['completed', 'total'])
  }

  /**
   * The outcome bar's two segments out of the total, and the Close
   * button's name.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static doneNeedsCountsAndCloseLabel ({ done, values, closeLabel }) {
    return !done || (given(values, ['succeeded', 'failed', 'total']) && closeLabel.trim() !== '')
  }

  /**
   * The outcome bar is hidden from screen readers: the lines say the result
   * in words, so colour is never the only cue.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static doneNeedsAnOutcomeLine ({ done, slots }) {
    return !done || slots.outcomes.length > 0
  }

  /**
   * The box the view can focus, named by the title: the status region
   * first, in the same place in both phases so the change of phase is
   * announced, then the phase's rows.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const box = this.htmlTag('div', {
      id: `${this.id}-box`,
      attributes: { tabindex: -1 },
      aria: { labelledby: `${this.id}-status` },
      classes: `${FLOATING_BOX_CLASSES} ${FOCUS_RING} tw:flex tw:flex-col tw:px-4 ${RUNNING_BOX} ${DONE_BOX}`
    })
    const status = this.htmlTag('span', { id: `${this.id}-status`, attributes: { role: 'status' }, classes: 'tw:sr-only' })
    return box.render(html`${status.render(this.title)}${this.done ? doneRows(this) : runningRows(this)}`)
  }

  /** The dismiss action's own method, before the caller's: the view swaps the box out. */
  dismiss () {}

  /** Close was pressed. */
  requestDismiss () {
    this.dispatch('dismiss')
  }
}

/**
 * @param {Record<string, unknown>} values what the caller passed
 * @param {string[]} names
 * @returns {boolean} whether the caller passed every one of them
 */
function given (values, names) {
  return names.every(name => values[name] !== undefined)
}

/**
 * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} status
 * @returns {import('lit-html').TemplateResult} the title as it shows: the status region says it, so a screen reader
 *   moving through the box doesn't hear it twice
 */
function titleOf (status) {
  return TextController.render({ font: 'ui', size: 'mediumSmall', weight: 'semibold', aria: { hidden: true }, slots: { default: status.title } })
}

/**
 * The spinner, the title and the percentage, then the bar at `completed` of
 * `total`, which says the percentage to screen readers.
 *
 * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} status
 * @returns {import('lit-html').TemplateResult}
 */
function runningRows (status) {
  const percent = status.percentText
    ? TextController.render({
      font: 'ui',
      size: 'small',
      tone: 'muted',
      tabular: true,
      aria: { hidden: true },
      classes: { 'tw:ml-auto': true },
      slots: { default: status.percentText }
    })
    : nothing
  return html`
    <div class="tw:flex tw:items-center tw:gap-2">${SpinnerController.render()}${titleOf(status)}${percent}</div>
    ${ProgressBarController.render({
      size: 'small',
      values: { value: status.completed, max: status.total, label: status.title, valueText: status.percentText }
    })}`
}

/**
 * The title and Close, the bar split by outcome (success, then danger, in
 * proportion to the total), then one line per outcome.
 *
 * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} status
 * @returns {import('lit-html').TemplateResult}
 */
function doneRows (status) {
  // an outcome no item had draws no segment, so no gap is left for it
  const segments = [{ variant: 'success', values: { value: status.succeeded } }, { variant: 'danger', values: { value: status.failed } }]
    .filter(segment => segment.values.value > 0)
  // Wrapped, as on the boards: a failure's reason is the point of its line. Lines keep no state of their own (an
  // outcome's facts are no path), so lit reusing them by position needs no repeat().
  const lines = status.slots.outcomes.map(line => line.render({ wrap: true }))
  return html`
    <div class="tw:flex tw:items-center tw:gap-2">
      ${titleOf(status)}
      ${IconButtonController.render({
        variant: 'invisible',
        size: 'small',
        classes: { 'tw:ml-auto': true },
        values: { label: status.closeLabel },
        slots: { icon: { values: { name: 'x' } } },
        actions: { press: status.boundMethodToChildComponent('requestDismiss') }
      })}
    </div>
    ${ProgressBarController.render({
      size: 'small',
      aria: { hidden: true },
      classes: OUTCOME_BAR_HEIGHT,
      // hidden, so never announced: the label and value text are there for ProgressBar's own rules
      values: { value: status.succeeded + status.failed, max: status.total, label: status.title, valueText: status.title },
      slots: { segments }
    })}
    <div class="tw:flex tw:flex-col tw:gap-1.5">${lines}</div>`
}
