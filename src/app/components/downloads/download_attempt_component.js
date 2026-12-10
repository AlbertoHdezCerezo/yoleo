import { AttemptState } from '../../models/attempt_states.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { LabelComponent } from '../../../lib/ui_framework/components/label_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { LogComponent } from '../../../lib/ui_framework/components/log_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** @typedef {import('../../models/attempt.js').Attempt} Attempt */
/** @typedef {import('../../models/attempt.js').AttemptStep} AttemptStep */
/** @typedef {import('../../../lib/logging/index.js').Log} Log */

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

/** An attempt's states: a download's, but for queued, which comes before any attempt. */
const STATES = StateLabel.downloadStates.filter(state => state !== QUEUED)

/** The states of an attempt under way: reading the page and the file, or sending it. */
const RUNNING = [READING, SENDING]

/** The states with a bar in the header: work still under way, or held where it stopped. */
const GOING = [...RUNNING, PAUSED]

/**
 * The states said aloud: started, paused, failed and sent. The user cancels
 * an attempt themselves, and an interruption happens with the browser closed.
 */
const ANNOUNCED = [...RUNNING, PAUSED, FAILED, ON_YOUR_REMARKABLE]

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
const MUTED_TITLE = 'tw:**:data-[component=ui--list-item-title]:text-ink-muted'

/** A download's stages, in the order the pipeline runs them, and each one's icon. */
const STAGE_ICONS = Object.freeze({ fetch: 'download', parse: 'file', send: 'tablet' })
const STAGES = Object.freeze(Object.keys(STAGE_ICONS))

/** The states a step closes in when the attempt stopped in it: the step keeps the attempt's. */
const STOPPED_STEP_STATES = Object.freeze([PAUSED, CANCELLED, FAILED])

/**
 * The states in which the stages not reached may still be reached: "yet". An interrupted attempt is finished: it
 * goes on as a new attempt.
 */
const MAY_GO_ON = Object.freeze([READING, SENDING, PAUSED])

/** A log line's tone, from the level the pipeline logged it at. */
const LINE_TONES = Object.freeze({ debug: 'muted', info: 'plain', warn: 'attention', error: 'danger' })

/** The details' last row, by the attempt's state: where it stopped, or where it was saved. */
const STOP_TERMS = Object.freeze({ [PAUSED]: 'paused', [CANCELLED]: 'cancelled', [INTERRUPTED]: 'stopped', [FAILED]: 'stopped' })
const STOP_TONES = Object.freeze({ [INTERRUPTED]: 'attention', [FAILED]: 'danger' })

const FULL_PERCENT = 100

/**
 * The words a card from an Attempt shows, translated and formatted by the
 * view (CU-1): the model gives the facts, and each function words them.
 * Times are ISO 8601, sizes bytes.
 *
 * @typedef {object} DownloadAttemptWords
 * @property {(number: number) => string} heading the card's heading ("Attempt 2"), also the bar's name
 * @property {Record<string, string>} states each state's word, by the state (`reading`: "Downloading", …)
 * @property {string} showSteps the fold row's words while the steps are folded
 * @property {string} hideSteps the fold row's words while they show
 * @property {(times: { state: string, startedAt: string, endedAt: string | null }) => string} time when it
 *   started and how long it took ("Today, 10:48 · 21 s"); `endedAt` is when it finished, or paused, and null
 *   while it runs
 * @property {(progress: { percent: number, step: number, steps: number }) => string} progress the bar's words
 *   ("38% · step 2 of 3")
 * @property {(summary: { state: string, done: number, step: number, steps: number }) => string} summary the fold
 *   row's summary ("1 done, stopped at step 2 of 3"): how many stages are done, the one it reached last, and how
 *   many there are
 * @property {Record<string, string>} stages each stage's name, by its key (`fetch`, `parse`, `send`)
 * @property {Record<string, string>} stepStates the word of a step `done`, `paused`, `interrupted`, `cancelled` or
 *   `failed`; a step under way says the attempt's state's word
 * @property {(facts: { step: AttemptStep, state: string }) => string} stepFacts what follows a step's state word
 *   ("10:48:31 · 1 s"), from the step and how it reads: `done`, `running`, `paused`, `interrupted`, `cancelled` or
 *   `failed` (an interrupted step is still open, as one running is)
 * @property {(stages: string[]) => string} notReachedTitle the title of the row for the stages not reached, by
 *   their keys ("Check the document, send it")
 * @property {(left: { count: number, going: boolean }) => string} notReachedFacts its line ("2 steps not reached
 *   yet"), `going` while they may still be
 * @property {(at: string) => string} lineTime a log line's time ("10:48:31")
 * @property {DownloadAttemptDetailWords} details
 */

/**
 * The card's details: the configuration and the folder, then where it
 * stopped or where it was saved.
 *
 * @typedef {object} DownloadAttemptDetailWords
 * @property {{ term: string, value: (configuration: object) => string }} configuration the configuration it used,
 *   as plain data
 * @property {{ term: string }} folder
 * @property {{ paused: string, cancelled: string, stopped: string, value: (stop: { stage: string | null, reason: string | null, progress: { done: number, total: number } | null }) => string }} stop
 *   the terms "Paused at", "Cancelled at" and "Stopped at" (interrupted or failed), and the stage it stopped in, the
 *   failure's reason and the progress, worded ("Check the document: the file is too large"); each may be null, as
 *   for an attempt cancelled before its first stage
 * @property {{ term: string, value: (document: { folderPath: string, documentName: string, format: string | null, sizeBytes: number | null }) => string }} savedAs
 *   where it was saved on the reMarkable
 */

/**
 * One attempt at a download, as a card: a header with the heading, a Label
 * for the attempt's state, from StateLabel, its time and duration, a bar
 * while it runs or is paused and a small DescriptionList of facts; then a
 * full-width fold row ("Show steps", "Hide steps") with a summary; then the steps, a List of
 * expandable rows, one per step (a stage entered again after a pause is a
 * step of its own), and one muted row for the stages not reached. It has no buttons of its own: actions live in the area's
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
 * **From the model.** `DownloadAttempt.optionsFor(attempt, { logs, words })`
 * gives the options for an Attempt (`src/app/models/attempt.js`) and its
 * logs (`attempt.logs()`): one row per step it went through, of the
 * pipeline's three stages, each with the logs written in it. The view passes
 * the words and the formats, and adds the id and `open`.
 *
 * @example
 * // from the model
 * DownloadAttempt.render({ ...DownloadAttempt.optionsFor(attempt, { logs: await attempt.logs(), words }), id: `attempt-${attempt.id}` })
 *
 * @example
 * // the same options, passed directly
 * DownloadAttempt.render({
 *   values: { state: 'reading', open: true, showLabel: 'Show steps', hideLabel: 'Hide steps', progressText: '37% · step 1 of 3' },
 *   slots: {
 *     heading: 'Attempt 1',
 *     state: 'Downloading',
 *     time: 'Today, 11:41 · under way',
 *     progress: { values: { value: 37, label: 'Attempt 1' } },
 *     details: { slots: { items: [{ slots: { term: 'Configuration', default: 'Default · up to 100 MB' } }, { slots: { term: 'Folder', default: '/YoLeo' } }] } },
 *     summary: 'On step 1 of 3',
 *     steps: [
 *       { slots: { default: 'Get the document', leadingVisual: { values: { name: 'download' } }, descriptions: [downloading], extra: html`${bar}${log}` } }
 *     ],
 *     notReached: { slots: { default: 'Check the document, send it', leadingVisual: { values: { name: 'file' } }, descriptions: [{ slots: { icon: { values: { name: 'square' } }, default: '2 steps not reached yet' } }] } }
 *   }
 * })
 */
export class DownloadAttemptComponent extends BaseComponent {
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
    this.rendersOne('progress', { component: ProgressBarComponent })
    this.rendersOne('details', { component: DescriptionListComponent })
    this.rendersOne('summary', { required: true })
    // none when it failed before its first stage, with no account connected (DL-15)
    this.rendersMany('steps')
    this.rendersOne('notReached')

    this.validates('foldRowMustHaveItsWords', 'progressOnlyWhileGoing', 'progressMustHaveItsWords', 'stepsMustHaveARow')
  }

  /**
   * The card's options for an Attempt. The model drives the card: its state,
   * its progress while it goes, the configuration and folder it used, where
   * it stopped or was saved, and one row per step it went through, each with
   * the logs written in it, then one row for the stages it did not reach. A
   * log's tone follows its level, and its stage is its context's `stage`. The view passes the words
   * and the formats; whether the steps show, and the id, stay its own, as
   * they are for DownloadDetail.
   *
   * @param {Attempt} attempt one that started: not queued
   * @param {object} options
   * @param {Log[]} options.logs its logs, oldest first, from `attempt.logs()`
   * @param {DownloadAttemptWords} options.words
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} the card's
   *   options, to which the view adds its id and whether it is open
   */
  static optionsFor (attempt, { logs, words }) {
    const heading = words.heading(attempt.number)
    const percent = DownloadAttemptComponent.#percentOf(attempt.progress)
    const bar = GOING.includes(attempt.state) && percent !== null
    const states = attempt.steps.map(step => DownloadAttemptComponent.#stepStateOf(step, attempt.state))
    const reached = attempt.steps.length === 0 ? 0 : STAGES.indexOf(attempt.steps.at(-1).stage) + 1
    const done = new Set(attempt.steps.filter((_, index) => states[index] === 'done').map(({ stage }) => stage)).size

    return {
      values: {
        state: attempt.state,
        showLabel: words.showSteps,
        hideLabel: words.hideSteps,
        progressText: bar ? words.progress({ percent, step: reached, steps: STAGES.length }) : ''
      },
      slots: {
        heading,
        state: words.states[attempt.state],
        time: words.time({ state: attempt.state, startedAt: attempt.startedAt, endedAt: DownloadAttemptComponent.#endedAtOf(attempt) }),
        progress: bar ? { values: { value: percent, label: heading } } : null,
        details: { slots: { items: DownloadAttemptComponent.#detailsFor(attempt, words.details) } },
        summary: words.summary({ state: attempt.state, done, step: reached, steps: STAGES.length }),
        steps: attempt.steps.map((step, index) => DownloadAttemptComponent.#stepFor({ attempt, logs, index, state: states[index], words })),
        notReached: DownloadAttemptComponent.#notReachedFor(attempt.state, reached, words)
      }
    }
  }

  /**
   * @param {{ done: number, total: number } | null} progress
   * @returns {number | null} how much is done, 0 to 100; null before its first progress or with nothing to measure
   */
  static #percentOf (progress) {
    return progress === null || progress.total <= 0 ? null : Math.floor(progress.done / progress.total * FULL_PERCENT)
  }

  /**
   * @param {Attempt} attempt
   * @returns {string | null} when it finished or, paused, when its last step closed; null while it runs
   */
  static #endedAtOf (attempt) {
    if (attempt.finishedAt !== null) return attempt.finishedAt
    return attempt.state === PAUSED ? attempt.steps.at(-1)?.endedAt ?? null : null
  }

  /**
   * How a step reads: `done` once it closed going on, the state it stopped in, or `running` while the attempt is in
   * it, `interrupted` when the background stopped in it.
   *
   * @param {AttemptStep} step
   * @param {string} attemptState
   * @returns {string} a step's state, as `StateLabel.forStep` draws it
   */
  static #stepStateOf (step, attemptState) {
    if (STOPPED_STEP_STATES.includes(step.state)) return step.state
    if (step.endedAt !== null) return 'done'
    return attemptState === INTERRUPTED ? INTERRUPTED : 'running'
  }

  /**
   * @param {Attempt} attempt
   * @param {DownloadAttemptDetailWords} words
   * @returns {object[]} DescriptionList items: the configuration, the folder, and where it stopped or was saved
   */
  static #detailsFor (attempt, words) {
    const item = (term, value, tone) => ({ slots: { term, default: tone ? TextComponent.render({ tone, slots: { default: value } }) : value } })
    const items = [
      item(words.configuration.term, words.configuration.value(attempt.configuration)),
      item(words.folder.term, attempt.folderPath)
    ]
    if (attempt.state === ON_YOUR_REMARKABLE) {
      const { folderPath, documentName, format, sizeBytes } = attempt
      return [...items, item(words.savedAs.term, words.savedAs.value({ folderPath, documentName, format, sizeBytes }))]
    }
    if (!Object.hasOwn(STOP_TERMS, attempt.state)) return items

    const stop = {
      stage: attempt.steps.at(-1)?.stage ?? attempt.failure?.stage ?? null,
      reason: attempt.failure?.reason ?? null,
      progress: attempt.progress
    }
    return [...items, item(words.stop[STOP_TERMS[attempt.state]], words.stop.value(stop), STOP_TONES[attempt.state])]
  }

  /**
   * One step as ListItem options: the stage's icon and name, its state line,
   * and in its extra the bar while it has one, over the logs written in it.
   *
   * @param {object} options
   * @param {Attempt} options.attempt
   * @param {Log[]} options.logs the attempt's
   * @param {number} options.index the step's position
   * @param {string} options.state how it reads, as `StateLabel.forStep` draws it
   * @param {DownloadAttemptWords} options.words
   * @returns {object} ListItem options
   */
  static #stepFor ({ attempt, logs, index, state, words }) {
    const step = attempt.steps[index]
    const name = words.stages[step.stage]
    const bar = ['running', PAUSED].includes(state) && step.percent !== null
      ? ProgressBarComponent.render({ size: 'small', paused: state === PAUSED, values: { value: step.percent, label: name } })
      : null
    const lines = logs
      .filter(written => DownloadAttemptComponent.#stepIndexOf(attempt.steps, written) === index)
      .map(written => ({ tone: LINE_TONES[written.level], values: { datetime: written.at }, slots: { time: words.lineTime(written.at), default: written.content } }))
    const log = lines.length > 0 ? LogComponent.render({ slots: { lines } }) : null
    const word = state === 'running' ? words.states[step.state] : words.stepStates[state]
    return {
      slots: {
        default: name,
        leadingVisual: { values: { name: STAGE_ICONS[step.stage] } },
        descriptions: [StateLabel.forStep(state).descriptionWith({ word, facts: words.stepFacts({ step, state }) })],
        // nothing to open when it has neither
        extra: bar || log ? html`<div class="tw:flex tw:flex-col tw:gap-2.5">${bar}${log}</div>` : undefined
      }
    }
  }

  /**
   * The step a log belongs to: the last one of its stage (its context's
   * `stage`) that started by the time it was written; else, for a log of no
   * stage or of a stage with no step yet ("paused before it started"), the
   * last one of any stage that started by then; else the first. No log is
   * left out (HI-4).
   *
   * @param {AttemptStep[]} steps
   * @param {Log} written
   * @returns {number} the step's position; -1 only when there are no steps
   */
  static #stepIndexOf (steps, written) {
    const startedBy = step => step.startedAt <= written.at
    const ofItsStage = steps.findLastIndex(step => step.stage === written.context.stage && startedBy(step))
    if (ofItsStage !== -1) return ofItsStage

    return Math.max(steps.findLastIndex(startedBy), steps.length > 0 ? 0 : -1)
  }

  /**
   * @param {string} state the attempt's
   * @param {number} reached how many stages it reached
   * @param {DownloadAttemptWords} words
   * @returns {object | null} ListItem options for the stages after the last one reached; null when it reached
   *   them all
   */
  static #notReachedFor (state, reached, words) {
    const left = STAGES.slice(reached)
    if (left.length === 0) return null

    return {
      slots: {
        default: words.notReachedTitle(left),
        leadingVisual: { values: { name: STAGE_ICONS[left[0]] } },
        descriptions: [{ slots: { icon: { values: { name: 'square' } }, default: words.notReachedFacts({ count: left.length, going: MAY_GO_ON.includes(state) }) } }]
      }
    }
  }

  /**
   * The fold row says what it does in both positions.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static foldRowMustHaveItsWords ({ showLabel, hideLabel }) {
    return showLabel.trim() !== '' && hideLabel.trim() !== ''
  }

  /**
   * A finished attempt has nothing left to measure.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static progressOnlyWhileGoing ({ slots, state }) {
    return !slots.progress.hasContent || GOING.includes(state)
  }

  /**
   * The bar's words show beside it and are what screen readers hear.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static progressMustHaveItsWords ({ slots, progressText }) {
    return !slots.progress.hasContent || progressText !== ''
  }

  /**
   * The steps show at least one row: a step reached, or the stages not reached.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static stepsMustHaveARow ({ slots }) {
    return slots.steps.length > 0 || slots.notReached.hasContent
  }

  /**
   * The header, the fold row, the steps while open, and the live region.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const live = this.htmlTag('span', { aria: { live: 'polite' }, classes: 'tw:sr-only' })
    const announcement = this.announcing && ANNOUNCED.includes(this.state)
      ? html`${this.slots.heading.render()}: ${this.slots.state.render()}`
      : nothing
    return html`
      ${DownloadAttemptComponent.headerFor(this)}
      ${DownloadAttemptComponent.foldRowFor(this)}
      ${this.open ? DownloadAttemptComponent.stepsFor(this) : nothing}
      ${live.render(announcement)}`
  }

  /**
   * The heading, the Label and the time on one line, then the bar with its
   * words and the details, on the page colour with a line under them.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static headerFor (attempt) {
    const { progress, details } = attempt.slots
    const bar = progress.hasContent
      ? html`
        <div class="tw:flex tw:items-center tw:gap-2.5">
          ${progress.render({ paused: attempt.state === 'paused', values: { valueText: attempt.progressText } })}
          ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', tabular: true, aria: { hidden: true }, classes: { 'tw:shrink-0': true, 'tw:whitespace-nowrap': true }, slots: { default: attempt.progressText } })}
        </div>`
      : nothing
    return html`
      <header class="tw:flex tw:flex-col tw:gap-3 tw:px-5 tw:py-4 tw:bg-page tw:border-b tw:border-line">
        <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2.5 tw:gap-y-1">
          ${HeadingComponent.render({ id: `${attempt.id}-heading`, tag: attempt.headingTag, size: 'xsmall', slots: { default: attempt.slots.heading.render() } })}
          ${LabelComponent.render(StateLabel.forDownload(attempt.state).labelWith({ word: attempt.slots.state.render() }))}
          ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', tabular: true, classes: { 'tw:ml-auto': true }, slots: { default: attempt.slots.time.render() } })}
        </div>
        ${bar}
        ${details.render({ size: 'small' })}
      </header>`
  }

  /**
   * The full-width toggle: a chevron, the show or hide words and the summary
   * on the right, all in its name. Its line under it shows only while open.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static foldRowFor (attempt) {
    // The space keeps the summary a word apart in the button's name; the flex row drops it from the look.
    return ButtonComponent.render({
      variant: 'invisible',
      block: true,
      alignContent: 'start',
      classes: FOLD_ROW,
      aria: { expanded: attempt.open, controls: attempt.open ? `${attempt.id}-steps` : null },
      slots: {
        leadingVisual: { values: { name: attempt.open ? 'chevron-down' : 'chevron-right' } },
        default: html`${attempt.open ? attempt.hideLabel : attempt.showLabel} ${TextComponent.render({
          font: 'ui', size: 'small', tone: 'muted', classes: { 'tw:ml-auto': true }, slots: { default: attempt.slots.summary.render() }
        })}`
      },
      actions: { press: attempt.boundMethodToChildComponent('toggle') }
    })
  }

  /**
   * The steps reached, each completed into an expandable row, then the
   * not-reached row, muted and plain.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} attempt
   * @returns {import('lit-html').TemplateResult}
   */
  static stepsFor (attempt) {
    // each step, and the step not reached, is a ListItem's options, which the rows complete
    const steps = attempt.slots.steps.map(step => step.render())
    const notReached = attempt.slots.notReached.hasContent ? attempt.slots.notReached.render() : undefined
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
    return ListComponent.render({ id: `${attempt.id}-steps`, slots: { items: [...rows, ...lastRow] } })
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
