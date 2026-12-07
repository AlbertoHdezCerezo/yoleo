import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import DescriptionList from '../common/description_list_controller.js'
import Heading from '../common/heading_controller.js'
import Icon from '../common/icon_controller.js'
import Label from '../common/label_controller.js'
import List from '../common/list_controller.js'
import ProgressBar from '../common/progress_bar_controller.js'
import Text from '../common/text_controller.js'

/** Each state's Label: its variant and leading icon. `x` only means close, so a failure is `no-access` (#204). */
const LABELS = {
  running: { variant: 'emphasis', icon: 'pulse' },
  paused: { variant: 'default', icon: 'pause' },
  interrupted: { variant: 'attention', icon: 'alert' },
  cancelled: { variant: 'default', icon: 'square' },
  failed: { variant: 'danger', icon: 'no-access' },
  succeeded: { variant: 'success', icon: 'check' }
}

/** The states with a bar in the header: work still under way, or held where it stopped. */
const GOING = ['running', 'paused']

/**
 * The states said aloud: started, paused, failed and sent. The user cancels
 * an attempt themselves, and an interruption happens with the browser closed.
 */
const ANNOUNCED = ['running', 'paused', 'failed', 'succeeded']

/**
 * The muted look of the not-reached row's title, a ListItemTitle inside it:
 * a rule about a child, which no option of ListItem reaches.
 */
const MUTED_TITLE = 'tw:**:data-[component=common--list-item-title]:text-ink-muted'

/**
 * One attempt at a download, as a card: a header with the heading, a Label
 * for the attempt's state, its time and duration, a bar while it runs or is
 * paused and a small DescriptionList of facts; then a full-width fold row
 * ("Show steps", "Hide steps") with a summary; then the steps, a List of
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
 * when it appears running (it started), and when its state changes to
 * paused, failed or succeeded (it was sent). Every word comes from the
 * caller, translated and formatted.
 *
 * @example
 * DownloadAttempt.render({
 *   values: { state: 'running', open: true, showLabel: 'Show steps', hideLabel: 'Hide steps', progressText: '38% · step 2 of 4' },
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
    this.value('state', StimulusValueTypes.String, { default: 'running', in: Object.keys(LABELS) })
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
    const { variant, icon } = LABELS[attempt.state]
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
          ${Label.render({ variant, slots: { default: attempt.slots.state, leadingVisual: { values: { name: icon } } } })}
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
    const button = attempt.htmlTag('button', {
      attributes: { type: 'button' },
      aria: { expanded: attempt.open, controls: attempt.open ? `${attempt.id}-steps` : null },
      classes: 'tw:flex tw:w-full tw:items-center tw:gap-2 tw:px-5 tw:py-2.5 tw:border-0 tw:bg-surface tw:text-ink ' +
        'tw:font-ui tw:text-[13px] tw:font-semibold tw:text-left tw:cursor-pointer tw:hover:bg-sunk ' +
        'tw:aria-expanded:border-b tw:aria-expanded:border-line ' +
        'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2 tw:focus-visible:outline-edge',
      stimulus: [attempt.stimulus.action('click', 'toggle')]
    })
    // The space keeps the summary a word apart in the button's name; the flex row drops it from the look.
    return button.render(html`
      ${Icon.render({ values: { name: attempt.open ? 'chevron-down' : 'chevron-right' } })}
      <span>${attempt.open ? attempt.hideLabel : attempt.showLabel}</span>
      ${Text.render({ font: 'ui', size: 'small', tone: 'muted', classes: { 'tw:ml-auto': true }, slots: { default: attempt.slots.summary } })}`)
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

  // A running attempt that appears has just started; any other one is old news until its state changes.
  connect () {
    this.#connected = true
    this.announcingValue = this.stateValue === 'running'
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
