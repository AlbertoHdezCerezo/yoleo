import ProgressBar from '../common/progress_bar_controller.js'
import StateLabel from '../common/state_label.js'
import Text from '../common/text_controller.js'
import { html } from '../../lib/ui_framework/index.js'
import { ArgumentError, describe } from '../../lib/ui_framework/errors.js'

/**
 * An inline action of a row, as the view passes it.
 *
 * @typedef {object} RowAction
 * @property {string} label the button's name, translated
 * @property {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} press the view's method
 */

/**
 * The row's ⋯ menu, as the view passes it.
 *
 * @typedef {object} RowMenu
 * @property {string} label the trigger's name, translated ("More actions")
 * @property {object[]} groups MenuGroup options
 */

/** What a row shows under its state line. */
const THIRD_LINES = Object.freeze({ none: 'none', bar: 'bar', pausedBar: 'pausedBar', reason: 'reason' })

/** Each inline action's icon. Cancel is `x`; the Cancelled state's own icon stays StateLabel's `square`. */
const ACTION_ICONS = Object.freeze({
  pause: 'pause',
  cancel: 'x',
  resume: 'play',
  tryAgain: 'retry',
  sendAgain: 'retry',
  openInDocuments: 'file'
})

/**
 * One download as a row of a Downloads list, on every surface. Like
 * StateLabel, it is not a component: a List's `items` slot takes only
 * ListItem options, so this class turns what a view knows about one download
 * into those options, and keeps in one place which states are raised, which
 * have a bar or a reason, and which actions they show inline.
 *
 * It holds no data and makes no requests: every word, number and method
 * comes from the view (CU-1). ListItem's own rules still run when the List
 * renders.
 *
 * The Downloads list selects like every list (see "Select mode" in
 * `docs/design/components.md`): its List passes `selecting` to the rows, so
 * a row in select mode shows its checkbox instead of its actions and More.
 *
 * @example
 * Common.List.render({
 *   aria: { label: 'Downloads' },
 *   selecting: this.selecting,
 *   slots: {
 *     items: [DownloadRow.forDownload('failed').itemWith({
 *       id: 'download-12',
 *       title: 'Quarterly letter, Q3',
 *       link: 'letters.example.org/2026/q3/quarterly-letter.pdf',
 *       word: 'Failed',
 *       facts: 'PDF · /YoLeo · 10:48',
 *       reason: 'The website refused access (403).',
 *       selectLabel: 'Select Quarterly letter, Q3',
 *       actions: { tryAgain: { label: 'Try again', press: this.boundMethodToChildComponent('tryAgain') } },
 *       menu: { label: 'More actions', groups: this.rowMenuGroups(download) },
 *       select: this.boundMethodToChildComponent('toggleSelection'),   // event.detail.selected
 *       open: this.boundMethodToChildComponent('showDetails')
 *     })]
 *   }
 * })
 */
export default class DownloadRow {
  /** @type {string} */
  #state
  /** @type {StateLabel} */
  #stateLabel
  /** @type {boolean} */
  #prominent
  /** @type {string} */
  #thirdLine
  /** @type {string[]} */
  #inlineActions

  /**
   * @param {object} row
   * @param {string} row.state one of StateLabel's download states
   * @param {boolean} row.prominent whether the row is raised on the surface colour, while the download is under way
   * @param {string} row.thirdLine one of THIRD_LINES
   * @param {string[]} row.inlineActions the actions the row shows on its title's line, in order
   */
  constructor ({ state, prominent, thirdLine, inlineActions }) {
    this.#state = state
    this.#stateLabel = StateLabel.forDownload(state)
    this.#prominent = prominent
    this.#thirdLine = thirdLine
    this.#inlineActions = inlineActions
  }

  /**
   * The row of a download in that state.
   *
   * @param {string} state one of `reading`, `sending`, `queued`, `paused`, `cancelled`, `interrupted`, `failed`,
   *   `onYourRemarkable`
   * @returns {DownloadRow}
   * @throws {ArgumentError} when downloads have no such state
   */
  static forDownload (state) {
    if (!Object.hasOwn(DOWNLOAD_ROWS, state)) {
      throw new ArgumentError({ message: `No download state ${describe(state)}`, state })
    }
    return DOWNLOAD_ROWS[state]
  }

  /**
   * The options of the download's ListItem, for a List's `items`.
   *
   * @param {object} download what the view knows about the download, formatted and translated
   * @param {string} download.id the row's id; its buttons and menu point at `${id}-title`
   * @param {string} download.title
   * @param {string} download.link the short link
   * @param {string} download.word the state's word
   * @param {string} download.facts the rest of the state line ("PDF · /YoLeo · 10:48")
   * @param {number} [download.progress] how far it has got, 0 to 100, while under way only
   * @param {string} [download.progressText] the same, in words ("30%"), while under way only
   * @param {string} [download.reason] why it failed, when failed only
   * @param {string} download.selectLabel the checkbox's name
   * @param {boolean} [download.selected]
   * @param {boolean} [download.current] whether it is the open row
   * @param {Record<string, RowAction>} [download.actions] the state's inline actions, by name
   * @param {RowMenu} download.menu
   * @param {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} [download.select]
   *   the view's method for the checkbox, which reads `event.detail.selected`
   * @param {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} [download.open]
   *   the view's method for the title, which opens the download's details
   * @returns {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} ListItem options
   * @throws {ArgumentError} when the options break one of the row's rules
   */
  itemWith ({
    id, title, link, word, facts, progress, progressText, reason, selectLabel,
    selected = false, current = false, actions = {}, menu, select, open
  }) {
    this.#validateProgressIsGivenWhileUnderWay({ progress, progressText })
    this.#validateProgressIsOnlyForADownloadUnderWay({ progress, progressText })
    this.#validateReasonIsGivenWhenFailed({ reason })
    this.#validateReasonIsOnlyForAFailedDownload({ reason })
    this.#validateEveryInlineActionHasItsLabelAndPress({ actions })
    this.#validateNoActionIsGivenThatTheStateDoesNotShow({ actions })

    return {
      id,
      prominent: this.#prominent,
      selected,
      current,
      values: { selectLabel, interactive: true },
      slots: {
        default: title,
        descriptions: [
          { slots: { icon: { values: { name: 'link' } }, default: link } },
          this.#stateLabel.descriptionWith({ word, facts }),
          ...(this.#thirdLine === THIRD_LINES.reason ? [{ wrap: true, slots: { default: reason } }] : [])
        ],
        ...(this.#showsABar && { extra: this.#barWith({ title, progress, progressText }) }),
        trailingActions: this.#inlineActions.map(name => ({
          values: { label: actions[name].label },
          slots: { icon: { values: { name: ACTION_ICONS[name] } } },
          actions: { press: actions[name].press }
        })),
        trailingMenu: {
          values: { align: 'end' },
          slots: {
            iconButton: {
              variant: 'invisible',
              size: 'small',
              values: { label: menu.label },
              aria: { describedby: `${id}-title` },
              slots: { icon: { values: { name: 'more' } } }
            },
            groups: menu.groups
          }
        }
      },
      actions: { ...(select && { select }), ...(open && { open }) }
    }
  }

  /** @returns {string[]} the actions the row shows on its title's line, in order; the rest go in its menu */
  get inlineActions () {
    return this.#inlineActions
  }

  /** @returns {boolean} whether the row shows how far the download has got */
  get #showsABar () {
    return this.#thirdLine === THIRD_LINES.bar || this.#thirdLine === THIRD_LINES.pausedBar
  }

  /**
   * The thin bar, named by the title, then the percentage beside it, hidden
   * from screen readers: the bar's value text already says it.
   *
   * @param {{ title: string, progress: number, progressText: string }} bar
   * @returns {import('lit-html').TemplateResult}
   */
  #barWith ({ title, progress, progressText }) {
    return html`
      <div class="tw:flex tw:items-center tw:gap-3">
        ${ProgressBar.render({
          size: 'small',
          paused: this.#thirdLine === THIRD_LINES.pausedBar,
          values: { value: progress, label: title, valueText: progressText }
        })}
        ${Text.render({
          size: 'small',
          tone: 'muted',
          tabular: true,
          classes: 'tw:shrink-0',
          aria: { hidden: true },
          slots: { default: progressText }
        })}
      </div>`
  }

  /** A download under way shows how far it has got. */
  #validateProgressIsGivenWhileUnderWay ({ progress, progressText }) {
    if (this.#showsABar && (progress === undefined || progressText === undefined)) {
      this.#raise('progressIsGivenWhileUnderWay', `A ${this.#state} download needs its progress and progressText`)
    }
  }

  /** Only a download under way has a bar. */
  #validateProgressIsOnlyForADownloadUnderWay ({ progress, progressText }) {
    if (!this.#showsABar && (progress !== undefined || progressText !== undefined)) {
      this.#raise('progressIsOnlyForADownloadUnderWay', `A ${this.#state} download has no progress`)
    }
  }

  /** A failed row says why (US-2). */
  #validateReasonIsGivenWhenFailed ({ reason }) {
    if (this.#thirdLine === THIRD_LINES.reason && reason === undefined) {
      this.#raise('reasonIsGivenWhenFailed', `A ${this.#state} download needs its reason`)
    }
  }

  /** Only a failed row has a reason. */
  #validateReasonIsOnlyForAFailedDownload ({ reason }) {
    if (this.#thirdLine !== THIRD_LINES.reason && reason !== undefined) {
      this.#raise('reasonIsOnlyForAFailedDownload', `A ${this.#state} download has no reason`)
    }
  }

  /** Every action the state shows is a named button that runs the view's method. */
  #validateEveryInlineActionHasItsLabelAndPress ({ actions }) {
    const incomplete = this.#inlineActions.find(name => !actions[name]?.label || !actions[name]?.press)
    if (incomplete !== undefined) {
      this.#raise('everyInlineActionHasItsLabelAndPress', `A ${this.#state} download needs a label and a press for ` +
        `${describe(incomplete)}`, { action: incomplete })
    }
  }

  /** A row shows only its state's inline actions; the rest are the menu's. */
  #validateNoActionIsGivenThatTheStateDoesNotShow ({ actions }) {
    const unshown = Object.keys(actions).find(name => !this.#inlineActions.includes(name))
    if (unshown !== undefined) {
      this.#raise('noActionIsGivenThatTheStateDoesNotShow', `A ${this.#state} download does not show ${describe(unshown)}`,
        { action: unshown })
    }
  }

  /**
   * @param {string} rule the broken rule's name
   * @param {string} message
   * @param {Record<string, unknown>} [details] what broke it
   * @throws {ArgumentError}
   */
  #raise (rule, message, details = {}) {
    throw new ArgumentError({ message: `DownloadRow: ${message}`, state: this.#state, rule, ...details })
  }
}

/** @type {Readonly<Record<string, DownloadRow>>} */
const DOWNLOAD_ROWS = Object.freeze({
  reading: new DownloadRow({ state: 'reading', prominent: true, thirdLine: THIRD_LINES.bar, inlineActions: ['pause', 'cancel'] }),
  sending: new DownloadRow({ state: 'sending', prominent: true, thirdLine: THIRD_LINES.bar, inlineActions: [] }),
  queued: new DownloadRow({ state: 'queued', prominent: true, thirdLine: THIRD_LINES.none, inlineActions: ['cancel'] }),
  paused: new DownloadRow({ state: 'paused', prominent: true, thirdLine: THIRD_LINES.pausedBar, inlineActions: ['resume', 'cancel'] }),
  cancelled: new DownloadRow({ state: 'cancelled', prominent: false, thirdLine: THIRD_LINES.none, inlineActions: ['sendAgain'] }),
  interrupted: new DownloadRow({ state: 'interrupted', prominent: true, thirdLine: THIRD_LINES.bar, inlineActions: ['resume', 'cancel'] }),
  failed: new DownloadRow({ state: 'failed', prominent: false, thirdLine: THIRD_LINES.reason, inlineActions: ['tryAgain'] }),
  onYourRemarkable: new DownloadRow({ state: 'onYourRemarkable', prominent: false, thirdLine: THIRD_LINES.none, inlineActions: ['openInDocuments'] })
})
