import { ArgumentError, describe } from '../errors.js'

/**
 * How one state of a download, a document, a notice, a batch's outcome or
 * an attempt's step looks at the start of a line of facts: its tone and its icon. Every view asks this class, so a
 * state looks the same everywhere and changes look in one place.
 *
 * It is not a component: it gives a ListItemDescription its options, in a
 * ListItem's `descriptions` or on its own, or a Label its options, where the
 * state stands apart (an attempt's card). The word itself always comes from
 * the caller, translated (CU-1); the tone colours the icon and the word, and
 * the word says what the colour shows.
 *
 * @example
 * const failed = StateLabel.forDownload('failed')
 * failed.tone      // 'danger'
 * failed.iconName  // 'no-access'
 *
 * // a row's line, in a ListItem's descriptions
 * descriptions: [failed.descriptionWith({ word: 'Failed', facts: 'PDF · 4.8 MB · /YoLeo' })]
 *
 * // the same line on its own, in a details pane
 * Ui.ListItemDescription.render(failed.descriptionWith({ word: 'Failed', facts: 'PDF · 4.8 MB · /YoLeo' }))
 */
export default class StateLabel {
  /** @type {string} */
  #tone
  /** @type {string} */
  #iconName

  /**
   * @param {object} label
   * @param {string} label.tone a ListItemDescription tone
   * @param {string} label.iconName an icon of the set in `icons.js`
   */
  constructor ({ tone, iconName }) {
    this.#tone = tone
    this.#iconName = iconName
  }

  /**
   * How a download in that state looks.
   *
   * @param {string} state one of `reading`, `sending`, `queued`, `paused`, `cancelled`, `interrupted`, `failed`,
   *   `onYourRemarkable`
   * @returns {StateLabel}
   * @throws {ArgumentError} when downloads have no such state
   */
  static forDownload (state) {
    return labelFrom(DOWNLOAD_STATES, 'download', state)
  }

  /** @returns {string[]} the states a download can be in, for a view's value to check against */
  static get downloadStates () {
    return Object.keys(DOWNLOAD_STATES)
  }

  /**
   * How a document in that state looks.
   *
   * @param {string} state one of `onYourRemarkable`, `nearing50Days`, `gone`, `untraceable`
   * @returns {StateLabel}
   * @throws {ArgumentError} when documents have no such state
   */
  static forDocument (state) {
    return labelFrom(DOCUMENT_STATES, 'document', state)
  }

  /** @returns {string[]} the states a document can be in, for a view's value to check against */
  static get documentStates () {
    return Object.keys(DOCUMENT_STATES)
  }

  /**
   * How a notice of that kind looks.
   *
   * @param {string} kind one of `onYourRemarkable`, `failed`, `downloadsWaiting`, `connection`, `nearing50Days`,
   *   `accessWithdrawn`
   * @returns {StateLabel}
   * @throws {ArgumentError} when notices have no such kind
   */
  static forNotice (kind) {
    return labelFrom(NOTICE_STATES, 'notice', kind)
  }

  /** @returns {string[]} the kinds a notice can be of, for a view's value to check against */
  static get noticeKinds () {
    return Object.keys(NOTICE_STATES)
  }

  /**
   * How one step of a download's attempt looks on its line: a stage it went
   * through, is in, or stopped in.
   *
   * @param {string} state one of `done`, `running`, `paused`, `interrupted`, `cancelled`, `failed`
   * @returns {StateLabel}
   * @throws {ArgumentError} when steps have no such state
   */
  static forStep (state) {
    return labelFrom(STEP_STATES, 'step', state)
  }

  /**
   * How a count of a batch's outcome looks ("2 queued", "1 couldn't").
   *
   * @param {string} outcome `succeeded` or `failed`
   * @returns {StateLabel}
   * @throws {ArgumentError} when a batch has no such outcome
   */
  static forOutcome (outcome) {
    return labelFrom(OUTCOME_STATES, 'outcome', outcome)
  }

  /** @returns {string} the ListItemDescription tone the state is drawn in */
  get tone () {
    return this.#tone
  }

  /** @returns {string} the name of the state's icon */
  get iconName () {
    return this.#iconName
  }

  /**
   * The options of a ListItemDescription that starts with the state: its
   * icon and word in the state's tone, then the facts. It adds nothing else,
   * so a caller can add `path: true` or other options on top.
   *
   * @param {object} line
   * @param {unknown} line.word the state's word, formatted and translated by the caller
   * @param {unknown} [line.facts] the rest of the line, formatted by the caller; without it, the word stands alone
   * @returns {import('../component/render_arguments.js').PassedRenderArguments}
   */
  descriptionWith ({ word, facts }) {
    return { tone: this.tone, slots: { icon: { values: { name: this.iconName } }, state: word, default: facts } }
  }

  /**
   * The options of a Label for the state: its variant from the tone, solid
   * for an ending (success or danger), and the state's icon before the word.
   *
   * @param {object} label
   * @param {unknown} label.word the state's word, formatted and translated by the caller
   * @returns {import('../component/render_arguments.js').PassedRenderArguments}
   */
  labelWith ({ word }) {
    return {
      variant: LABEL_VARIANTS[this.tone],
      solid: ENDINGS.includes(this.tone),
      slots: { default: word, leadingVisual: { values: { name: this.iconName } } }
    }
  }
}

/** The Label variant for each tone: the ink tone is emphasis, the muted one Label's default. */
const LABEL_VARIANTS = { ink: 'emphasis', muted: 'default', success: 'success', attention: 'attention', danger: 'danger' }

/** The tones of an ending, whose Label is solid. */
const ENDINGS = ['success', 'danger']

// Two icons differ from the boards, by the icon rules (one meaning per shape; `x` only removes or closes): Failed and
// Gone use `no-access`, and Cancelled uses `square` (stop). "On your reMarkable" is success everywhere (decision 1).

/** @type {Readonly<Record<string, StateLabel>>} */
const DOWNLOAD_STATES = Object.freeze({
  reading: new StateLabel({ tone: 'ink', iconName: 'download-tray' }),
  sending: new StateLabel({ tone: 'ink', iconName: 'upload' }),
  queued: new StateLabel({ tone: 'muted', iconName: 'clock' }),
  paused: new StateLabel({ tone: 'muted', iconName: 'pause' }),
  cancelled: new StateLabel({ tone: 'muted', iconName: 'square' }),
  interrupted: new StateLabel({ tone: 'attention', iconName: 'pulse' }),
  failed: new StateLabel({ tone: 'danger', iconName: 'no-access' }),
  onYourRemarkable: new StateLabel({ tone: 'success', iconName: 'check' })
})

/** @type {Readonly<Record<string, StateLabel>>} */
const DOCUMENT_STATES = Object.freeze({
  onYourRemarkable: new StateLabel({ tone: 'success', iconName: 'check' }),
  nearing50Days: new StateLabel({ tone: 'attention', iconName: 'alert' }),
  gone: new StateLabel({ tone: 'danger', iconName: 'no-access' }),
  untraceable: new StateLabel({ tone: 'muted', iconName: 'question' })
})

/** @type {Readonly<Record<string, StateLabel>>} */
// Each kind its own shape, so the Notices timeline tells them apart on its rail without colour (the timeline's boards)
const NOTICE_STATES = Object.freeze({
  onYourRemarkable: new StateLabel({ tone: 'success', iconName: 'tablet' }),
  failed: new StateLabel({ tone: 'danger', iconName: 'x' }),
  downloadsWaiting: new StateLabel({ tone: 'attention', iconName: 'pause' }),
  connection: new StateLabel({ tone: 'attention', iconName: 'cloud-off' }),
  nearing50Days: new StateLabel({ tone: 'attention', iconName: 'hourglass' }),
  accessWithdrawn: new StateLabel({ tone: 'danger', iconName: 'no-access' })
})

/** @type {Readonly<Record<string, StateLabel>>} */
const STEP_STATES = Object.freeze({
  done: new StateLabel({ tone: 'success', iconName: 'check' }),
  running: new StateLabel({ tone: 'ink', iconName: 'pulse' }),
  paused: new StateLabel({ tone: 'muted', iconName: 'pause' }),
  interrupted: new StateLabel({ tone: 'attention', iconName: 'alert' }),
  cancelled: new StateLabel({ tone: 'muted', iconName: 'square' }),
  failed: new StateLabel({ tone: 'danger', iconName: 'no-access' })
})

/** @type {Readonly<Record<string, StateLabel>>} */
const OUTCOME_STATES = Object.freeze({
  succeeded: new StateLabel({ tone: 'success', iconName: 'check' }),
  failed: new StateLabel({ tone: 'danger', iconName: 'no-access' })
})

/**
 * The label of a state its domain knows.
 *
 * @param {Readonly<Record<string, StateLabel>>} states the domain's labels, by state
 * @param {string} domain what has the state, for the error
 * @param {string} state
 * @returns {StateLabel}
 * @throws {ArgumentError} when the domain has no such state
 */
function labelFrom (states, domain, state) {
  if (!Object.hasOwn(states, state)) {
    throw new ArgumentError({ message: `No ${domain} state ${describe(state)}`, domain, state })
  }
  return states[state]
}
