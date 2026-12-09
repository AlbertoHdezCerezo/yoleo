import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { ArgumentError, describe } from '../../../lib/ui_framework/errors.js'

/**
 * An inline action of a row, as the view passes it.
 *
 * @typedef {object} RowAction
 * @property {string} label the button's name, translated
 * @property {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} press the view's method
 */

/**
 * The row's ⋯ menu, as the view passes it.
 *
 * @typedef {object} RowMenu
 * @property {string} label the trigger's name, translated ("More actions")
 * @property {object[]} groups MenuGroup options
 */

/** Each inline action's icon. */
const ACTION_ICONS = Object.freeze({
  rename: 'pencil',
  move: 'folder-move',
  sendAgain: 'retry'
})

/**
 * One document YoLeo sent as a row of a Documents list, on every surface.
 * Like StateLabel and DownloadRow, it is not a component: a List's `items`
 * slot takes only ListItem options, so this class turns what a view knows
 * about one document into those options, and keeps in one place which lines
 * a state shows, which states are dimmed, and which actions they show inline.
 *
 * It holds no data and makes no requests: every word and method comes from
 * the view (CU-1). ListItem's own rules still run when the List renders.
 *
 * In the side panel the rows leave their inline actions out (`inline:
 * false`); the menu always repeats them, so nothing is lost.
 *
 * The Documents list selects like every list (see "Select mode" in
 * `docs/design/components.md`): its List passes `selecting` to the rows, so
 * a row in select mode shows its checkbox instead of its actions and More.
 *
 * @example
 * Ui.List.render({
 *   aria: { label: 'Documents' },
 *   selecting: this.selecting,
 *   slots: {
 *     items: [DocumentRow.forDocument('nearing50Days').itemWith({
 *       id: 'document-42',
 *       title: 'Quarterly letter, Q2',
 *       folder: '/YoLeo',
 *       facts: 'PDF · 410 KB · 6 pages',
 *       word: 'Nearing 50 days',
 *       sent: 'Sent 2 Oct',
 *       explanation: 'Tracked for 3 more days.',
 *       selectLabel: 'Select Quarterly letter, Q2',
 *       actions: {
 *         rename: { label: 'Rename', press: this.boundMethodToChildComponent('askToRename') },
 *         move: { label: 'Move', press: this.boundMethodToChildComponent('askToMove') }
 *       },
 *       menu: { label: 'More actions', groups: this.rowMenuGroups(document) },
 *       select: this.boundMethodToChildComponent('toggleSelection'),   // event.detail.selected
 *       open: this.boundMethodToChildComponent('showDetails')
 *     })]
 *   }
 * })
 */
export default class DocumentRow {
  /** @type {string} */
  #state
  /** @type {StateLabel} */
  #stateLabel
  /** @type {boolean} */
  #onTheRemarkable
  /** @type {boolean} */
  #needsAnExplanation
  /** @type {string[]} */
  #inlineActions

  /**
   * @param {object} row
   * @param {string} row.state one of StateLabel's document states
   * @param {boolean} row.onTheRemarkable whether the document is still on the reMarkable, in a folder
   * @param {boolean} row.needsAnExplanation whether the state line is followed by a line that explains it
   * @param {string[]} row.inlineActions the actions the row shows on its title's line, in order
   */
  constructor ({ state, onTheRemarkable, needsAnExplanation, inlineActions }) {
    this.#state = state
    this.#stateLabel = StateLabel.forDocument(state)
    this.#onTheRemarkable = onTheRemarkable
    this.#needsAnExplanation = needsAnExplanation
    this.#inlineActions = inlineActions
  }

  /**
   * The row of a document in that state.
   *
   * @param {string} state one of `onYourRemarkable`, `nearing50Days`, `gone`, `untraceable`
   * @returns {DocumentRow}
   * @throws {ArgumentError} when documents have no such state
   */
  static forDocument (state) {
    if (!Object.hasOwn(DOCUMENT_ROWS, state)) {
      throw new ArgumentError({ message: `No document state ${describe(state)}`, state })
    }
    return DOCUMENT_ROWS[state]
  }

  /**
   * The options of the document's ListItem, for a List's `items`.
   *
   * @param {object} document what the view knows about the document, formatted and translated
   * @param {string} document.id the row's id; its buttons and menu point at `${id}-title`
   * @param {string} document.title
   * @param {string} [document.format] the format tile's word ("EPUB") when YoLeo has no preview; else the sheet
   * @param {string} [document.folder] the folder's path, while the document is on the reMarkable only
   * @param {string} document.facts the file's facts ("PDF · 2.2 MB · 15 pages")
   * @param {string} document.word the state's word
   * @param {string} document.sent when it was sent ("Sent today")
   * @param {string} [document.explanation] what the state means for the user, when the state needs it
   * @param {string} document.selectLabel the checkbox's name
   * @param {boolean} [document.selected]
   * @param {boolean} [document.current] whether it is the open row
   * @param {boolean} [document.inline] whether the row shows its inline actions; `false` in the side panel
   * @param {Record<string, RowAction>} [document.actions] the state's inline actions, by name
   * @param {RowMenu} document.menu
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} [document.select]
   *   the view's method for the checkbox, which reads `event.detail.selected`
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} [document.open]
   *   the view's method for the title, which opens the document's details
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} ListItem options
   * @throws {ArgumentError} when the options break one of the row's rules
   */
  itemWith ({
    id, title, format = '', folder, facts, word, sent, explanation, selectLabel,
    selected = false, current = false, inline = true, actions = {}, menu, select, open
  }) {
    const shownActions = inline ? this.#inlineActions : []
    this.#validateFolderIsGivenWhileOnTheRemarkable({ folder })
    this.#validateFolderIsOnlyForADocumentOnTheRemarkable({ folder })
    this.#validateExplanationIsGivenWhenTheStateNeedsOne({ explanation })
    this.#validateExplanationIsOnlyForAStateThatNeedsOne({ explanation })
    this.#validateEveryInlineActionHasItsLabelAndPress({ actions, shownActions })
    this.#validateNoActionIsGivenThatTheRowDoesNotShow({ actions, shownActions })

    return {
      id,
      selected,
      current,
      // a document no longer on the reMarkable is marked (DM-10); its state word says why
      dimmed: !this.#onTheRemarkable,
      values: { selectLabel, interactive: true },
      slots: {
        default: title,
        thumbnail: DocumentThumbnailComponent.render({ size: 'small', values: { format } }),
        descriptions: [
          ...(this.#onTheRemarkable ? [{ path: true, slots: { icon: { values: { name: 'folder' } }, default: folder } }] : []),
          { slots: { icon: { values: { name: 'file' } }, default: facts } },
          this.#stateLabel.descriptionWith({ word, facts: sent }),
          ...(this.#needsAnExplanation ? [{ wrap: true, slots: { default: explanation } }] : [])
        ],
        trailingActions: shownActions.map(name => ({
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

  /** A document on the reMarkable says which folder it is in (DM-1). */
  #validateFolderIsGivenWhileOnTheRemarkable ({ folder }) {
    if (this.#onTheRemarkable && folder === undefined) {
      this.#raise('folderIsGivenWhileOnTheRemarkable', `A ${this.#state} document needs its folder`)
    }
  }

  /** A document no longer on the reMarkable has no folder to show. */
  #validateFolderIsOnlyForADocumentOnTheRemarkable ({ folder }) {
    if (!this.#onTheRemarkable && folder !== undefined) {
      this.#raise('folderIsOnlyForADocumentOnTheRemarkable', `A ${this.#state} document has no folder`)
    }
  }

  /** A state that needs it says what it means for the user (MI-1, DM-10). */
  #validateExplanationIsGivenWhenTheStateNeedsOne ({ explanation }) {
    if (this.#needsAnExplanation && explanation === undefined) {
      this.#raise('explanationIsGivenWhenTheStateNeedsOne', `A ${this.#state} document needs its explanation`)
    }
  }

  /** Only a state that needs it has an explanation. */
  #validateExplanationIsOnlyForAStateThatNeedsOne ({ explanation }) {
    if (!this.#needsAnExplanation && explanation !== undefined) {
      this.#raise('explanationIsOnlyForAStateThatNeedsOne', `A ${this.#state} document has no explanation`)
    }
  }

  /** Every action the row shows is a named button that runs the view's method. */
  #validateEveryInlineActionHasItsLabelAndPress ({ actions, shownActions }) {
    const incomplete = shownActions.find(name => !actions[name]?.label || !actions[name]?.press)
    if (incomplete !== undefined) {
      this.#raise('everyInlineActionHasItsLabelAndPress', `A ${this.#state} document needs a label and a press for ` +
        `${describe(incomplete)}`, { action: incomplete })
    }
  }

  /** A row shows only its state's inline actions, and none without `inline`; the rest are the menu's. */
  #validateNoActionIsGivenThatTheRowDoesNotShow ({ actions, shownActions }) {
    const unshown = Object.keys(actions).find(name => !shownActions.includes(name))
    if (unshown !== undefined) {
      this.#raise('noActionIsGivenThatTheRowDoesNotShow', `A ${this.#state} document's row does not show ` +
        `${describe(unshown)}`, { action: unshown })
    }
  }

  /**
   * @param {string} rule the broken rule's name
   * @param {string} message
   * @param {Record<string, unknown>} [details] what broke it
   * @throws {ArgumentError}
   */
  #raise (rule, message, details = {}) {
    throw new ArgumentError({ message: `DocumentRow: ${message}`, state: this.#state, rule, ...details })
  }
}

/** @type {Readonly<Record<string, DocumentRow>>} */
const DOCUMENT_ROWS = Object.freeze({
  onYourRemarkable: new DocumentRow({ state: 'onYourRemarkable', onTheRemarkable: true, needsAnExplanation: false, inlineActions: ['rename', 'move'] }),
  nearing50Days: new DocumentRow({ state: 'nearing50Days', onTheRemarkable: true, needsAnExplanation: true, inlineActions: ['rename', 'move'] }),
  gone: new DocumentRow({ state: 'gone', onTheRemarkable: false, needsAnExplanation: true, inlineActions: ['sendAgain'] }),
  untraceable: new DocumentRow({ state: 'untraceable', onTheRemarkable: false, needsAnExplanation: true, inlineActions: ['sendAgain'] })
})
