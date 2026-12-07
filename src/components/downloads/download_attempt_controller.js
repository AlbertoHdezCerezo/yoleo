import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Button, { BUTTON_SIZES } from '../common/button_controller.js'
import DescriptionList from '../common/description_list_controller.js'
import Heading from '../common/heading_controller.js'
import Label from '../common/label_controller.js'
import List from '../common/list_controller.js'
import ProgressBar from '../common/progress_bar_controller.js'
import StateLabel from '../common/state_label.js'
import Text from '../common/text_controller.js'

/** An attempt's states: a download's, but for queued, which comes before any attempt. */
const STATES = StateLabel.downloadStates.filter(state => state !== 'queued')

/** The states of an attempt under way: reading the page and the file, or sending it. */
const RUNNING = ['reading', 'sending']

/** The states with a bar in the header: work still under way, or held where it stopped. */
const GOING = [...RUNNING, 'paused']

/**
 * The states said aloud: started, paused, failed and sent. The user cancels
 * an attempt themselves, and an interruption happens with the browser closed.
 */
const ANNOUNCED = [...RUNNING, 'paused', 'failed', 'onYourRemarkable']

/**
 * The fold row is an invisible Button across the card: its medium size, border, nowrap, tight line, outer focus
 * ring and press nudge give way to the row's padding, a line under it while open, and a ring inside. The span
 * around its words is a row that grows, so the summary goes to the right (the live region's span is out of the
 * flow).
 */
const FOLD_ROW = {
  [BUTTON_SIZES.medium]: false,
  'tw:border tw:whitespace-nowrap tw:leading-none tw:focus-visible:outline-offset-0': false,
  'tw:not-data-[inactive=true]:active:translate-x-0.5 tw:not-data-[inactive=true]:active:translate-y-0.5': false,
  'tw:gap-2 tw:px-5 tw:py-2.5 tw:text-[13px] tw:text-left': true,
  'tw:[&>span]:flex tw:[&>span]:flex-1 tw:[&>span]:items-center tw:[&>span]:gap-2': true,
  'tw:aria-expanded:border-b tw:aria-expanded:border-line tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2': true
}

/**
 * The muted look of the not-reached row's title, a ListItemTitle inside it:
 * a rule about a child, which no option of ListItem reaches.
 */
const MUTED_TITLE = 'tw:**:data-[component=common--list-item-title]:text-ink-muted'

/**
 * One attempt at a download, as a card: a header with the heading, a Label
 * for the attempt's state, from StateLabel, its time and duration, a bar
 * while it runs or is paused and a small DescriptionList of facts; then a
 * full-width fold row ("Show steps", "Hide steps") with a summary; then the steps, a List of
 * expandable rows, one per stage reached, and one muted row for the stages
 * not reached. It has no buttons of its own: actions live in the area's
 * header.
 *
 * It has Card's look, a 1px gray line with no ink edge and no shadow, but
 * draws its own box: Card pads its body, and the fold row and the steps run
 * edge to edge. It is an `<article>` named by its heading.
 *
 * **Steps.** `steps` and `notReached` take ListItem options, since a List
 * only takes its rows as options. The card makes each step interactive and
 * expandable, with a chevron as its trailing visual, and shows the step's
 * `extra` (its thin ProgressBar and its Log) only while it is expanded.
 * Whenever the steps are shown, the last step reached starts expanded and
 * the others folded; which ones the user toggled is kept while they stay
 * shown. `open` is where the steps start: the caller opens the newest
 * attempt, and the user's choice is kept afterwards.
 *
 * **Announcements.** The Log is not a live region, so the card says its
 * state once, politely, in a visually hidden region ("Attempt 3: Sending"):
 * when it appears reading or sending (it started), and when its state
 * changes to sending, paused, failed or on your reMarkable (it was sent).
 * Every word comes from the caller, translated and formatted.
 *
 * @example
 * DownloadAttempt.render({
 *   values: { state: 'reading', open: true, showLabel: 'Show steps', hideLabel: 'Hide steps', progressText: '38% · step 2 of 4' },
 *   slots: {
 *     heading: 'Attempt 1',
 *     state: 'Downloading',
 *     time: 'Today, 11:41 · 9 s so far',
 *     progress: { values: { value: 38, label: 'Attempt 1' } },
 *     details: { slots: { items: [{ slots: { term: 'Started by', default: 'You, from the toolbar' } }] } },
 *     summary: '1 done, on step 2 of 4',
 *     steps: [
 *       { slots: { default: 'Read the page', leadingVisual: { values: { name: 'globe' } }, descriptions: [readDone], extra: readLog } },
 *       { slots: { default: 'Download the file', leadingVisual: { values: { name: 'download' } }, descriptions: [downloading], extra: html`${bar}${downloadLog}` } }
 *     ],
 *     notReached: { slots: { default: 'Check the document, send it', leadingVisual: { values: { name: 'file' } }, descriptions: [{ slots: { icon: { values: { name: 'square' } }, default: '2 steps not reached yet' } }] } }
 *   }
 * })
 */
export default class DownloadAttempt extends BaseComponent {
  static {
    this.defaultTag('article', { allowed: ['article'] })
    this.classes('tw:flex tw:flex-col tw:bg-surface tw:text-ink tw:border tw:border-line')
    this.value('state', StimulusValueTypes.String, { default: 'reading', in: STATES })
    this.value('open', StimulusValueTypes.Boolean, { default: false })
    this.value('showLabel', StimulusValueTypes.String, { default: '' })
    this.value('hideLabel', StimulusValueTypes.String, { default: '' })
    this.value('headingTag', StimulusValueTypes.String, { default: 'h3', in: ['h2', 'h3', 'h4'] })
    this.value('progressText', StimulusValueTypes.String, { default: '' })
    // set by the card itself: the steps whose expansion the user switched, by position
    this.value('toggledSteps', StimulusValueTypes.Array, { default: [] })
    // set by the card itself: whether its state is said aloud, from its first change on
    this.value('announcing', StimulusValueTypes.Boolean, { default: false })
    this.aria({ labelledby: ({ id }) => `${id}-heading` })
    this.rendersOne('heading', { required: true })
    this.rendersOne('state', { required: true })
    this.rendersOne('time', { required: true })
    this.rendersOne('progress', { component: ProgressBar })
    this.rendersOne('details', { component: DescriptionList })
    this.rendersOne('summary', { required: true })
    this.rendersMany('steps', { required: true })
    this.rendersOne('notReached')

    this.validates('foldRowMustHaveItsWords', 'progressOnlyWhileGoing', 'progressMustHaveItsWords')
  }

  /**
   * The fold row says what it does in both positions.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static foldRowMustHaveItsWords ({ showLabel, hideLabel }) {
    return showLabel.trim() !== '' && hideLabel.trim() !== ''
  }

  /**
   * A finished attempt has nothing left to measure.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static progressOnlyWhileGoing ({ slots, state }) {
    return !slots.progress || GOING.includes(state)
  }

  /**
   * The bar's words show beside it and are what screen readers hear.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static progressMustHaveItsWords ({ slots, progressText }) {
    return !slots.progress || progressText !== ''
  }

  /**
   * The header, the fold row, the steps while open, and the live region.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const live = this.htmlTag('span', { aria: { live: 'polite' }, classes: 'tw:sr-only' })
    const announcement = this.announcing && ANNOUNCED.includes(this.state)
      ? html`${this.slots.heading}: ${this.slots.state}`
      : nothing
    return html`
      ${DownloadAttempt.headerFor(this)}
      ${DownloadAttempt.foldRowFor(this)}
      ${this.open ? DownloadAttempt.stepsFor(this) : nothing}
      ${live.render(announcement)}`
  }

  /**
   * The heading, the Label and the time on one line, then the bar with its
   * words and the details, on the page colour with a line under them.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static headerFor (attempt) {
    const { progress, details } = attempt.slots
    const bar = progress
      ? html`
        <div class="tw:flex tw:items-center tw:gap-2.5">
          ${progress.render({ paused: attempt.state === 'paused', values: { valueText: attempt.progressText } })}
          ${Text.render({ font: 'ui', size: 'small', tone: 'muted', tabular: true, aria: { hidden: true }, classes: { 'tw:shrink-0': true, 'tw:whitespace-nowrap': true }, slots: { default: attempt.progressText } })}
        </div>`
      : nothing
    return html`
      <header class="tw:flex tw:flex-col tw:gap-3 tw:px-5 tw:py-4 tw:bg-page tw:border-b tw:border-line">
        <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2.5 tw:gap-y-1">
          ${Heading.render({ id: `${attempt.id}-heading`, tag: attempt.headingTag, size: 'xsmall', slots: { default: attempt.slots.heading } })}
          ${Label.render(StateLabel.forDownload(attempt.state).labelWith({ word: attempt.slots.state }))}
          ${Text.render({ font: 'ui', size: 'small', tone: 'muted', tabular: true, classes: { 'tw:ml-auto': true }, slots: { default: attempt.slots.time } })}
        </div>
        ${bar}
        ${details ? details.render({ size: 'small' }) : nothing}
      </header>`
  }

  /**
   * The full-width toggle: a chevron, the show or hide words and the summary
   * on the right, all in its name. Its line under it shows only while open.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static foldRowFor (attempt) {
    // The space keeps the summary a word apart in the button's name; the flex row drops it from the look.
    return Button.render({
      variant: 'invisible',
      block: true,
      alignContent: 'start',
      classes: FOLD_ROW,
      aria: { expanded: attempt.open, controls: attempt.open ? `${attempt.id}-steps` : null },
      slots: {
        leadingVisual: { values: { name: attempt.open ? 'chevron-down' : 'chevron-right' } },
        default: html`${attempt.open ? attempt.hideLabel : attempt.showLabel} ${Text.render({
          font: 'ui', size: 'small', tone: 'muted', classes: { 'tw:ml-auto': true }, slots: { default: attempt.slots.summary }
        })}`
      },
      actions: { press: attempt.boundMethodToChildComponent('toggle') }
    })
  }

  /**
   * The steps reached, each completed into an expandable row, then the
   * not-reached row, muted and plain.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static stepsFor (attempt) {
    const { steps, notReached } = attempt.slots
    const lastReached = steps.length - 1
    const rows = steps.map((step, index) => {
      const expanded = (index === lastReached) !== attempt.toggledSteps.includes(index)
      return {
        ...step,
        data: { ...step.data, step: index },
        values: { ...step.values, interactive: true, expandable: true, expanded },
        slots: {
          ...step.slots,
          trailingVisual: { values: { name: expanded ? 'chevron-up' : 'chevron-down' } },
          extra: expanded ? step.slots.extra : undefined
        },
        actions: { ...step.actions, open: attempt.boundMethodToChildComponent('toggleStep') }
      }
    })
    const lastRow = notReached ? [{ ...notReached, classes: [notReached.classes, MUTED_TITLE] }] : []
    return List.render({ id: `${attempt.id}-steps`, slots: { items: [...rows, ...lastRow] } })
  }

  /** @type {boolean} whether it has connected, after which a change of state is news */
  #connected = false

  // An attempt that appears reading or sending has just started; any other one is old news until its state changes.
  connect () {
    this.#connected = true
    this.announcingValue = RUNNING.includes(this.stateValue)
  }

  disconnect () {
    this.#connected = false
  }

  /** Stimulus also calls it while connecting, before connect(): only later changes are news. */
  stateValueChanged () {
    if (this.#connected) this.announcingValue = true
  }

  /** The steps start over whenever they are shown or folded: the last one reached expanded. */
  openValueChanged () {
    this.toggledStepsValue = []
  }

  /** The fold row was pressed: shows or folds the steps. */
  toggle () {
    this.openValue = !this.openValue
  }

  /**
   * A step's title was pressed: expands or folds it.
   *
   * @param {CustomEvent} event the step's `open`, from its row
   */
  toggleStep (event) {
    const index = Number(event.currentTarget.dataset.step)
    const toggled = this.toggledStepsValue
    this.toggledStepsValue = toggled.includes(index) ? toggled.filter(step => step !== index) : [...toggled, index]
  }
}
