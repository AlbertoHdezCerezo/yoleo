import { AttemptState } from '../../app/models/attempt_states.js'
import { BaseComponent, html, nothing, repeat, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Blankslate from '../common/blankslate_controller.js'
import Button from '../common/button_controller.js'
import DescriptionList from '../common/description_list_controller.js'
import DocumentThumbnail from '../common/document_thumbnail_controller.js'
import Heading from '../common/heading_controller.js'
import ListItemDescription from '../common/list_item_description_controller.js'
import StateLabel from '../common/state_label.js'
import Text from '../common/text_controller.js'
import UnderlineNav from '../common/underline_nav_controller.js'
import DownloadAttempt from './download_attempt_controller.js'

/** How many attempts show before "Show N older attempts". */
const SHOWN_ATTEMPTS = 4

/** The DocumentThumbnail size each surface shows, as DocumentDetail's. */
const THUMBNAIL_SIZES = { popup: 'medium', sidePanel: 'medium', manager: 'large' }

/** The title's Heading size on each surface, as DocumentDetail's. */
const TITLE_SIZES = { popup: 'xsmall', sidePanel: 'xsmall', manager: 'small' }

/** @typedef {import('../../app/models/download.js').Download} Download */
/** @typedef {import('../../app/models/attempt.js').Attempt} Attempt */

/**
 * The words the pane shows for a Download, translated and formatted by the
 * view (CU-1). Times are ISO 8601.
 *
 * @typedef {object} DownloadDetailWords
 * @property {string} nav the tab list's name
 * @property {string} attempts the Attempts tab's words
 * @property {(count: number) => string} showOlder the button's words for the older attempts ("Show 2 older
 *   attempts")
 * @property {(facts: { state: string, attempts: number, folderPath: string | null }) => string | null} stateFacts
 *   what follows the state's word ("2 attempts"), or null for the word alone: its state, how many attempts started,
 *   and the latest one's folder
 * @property {{ name: string, folder: string, format: { term: string, value: (format: string) => string }, configuration: { term: string, value: (configuration: object) => string }, requested: { term: string, value: (at: string) => string } }} details
 *   the DescriptionList's terms and the words of its values; the format also labels the thumbnail ("PDF")
 * @property {{ heading: string, description: string }} empty the blank slate while no attempt has started
 * @property {import('./download_attempt_controller.js').DownloadAttemptWords} attempt each card's words; its
 *   `states` also word the download's state, queued included
 */

/**
 * Everything about one download, the one details pattern of every surface
 * (as DocumentDetail): the Manager's detail pane, the side panel's pinned
 * "Selected" area and the popup's drill-in. Top to bottom: the document's
 * heading (a DocumentThumbnail, the title, cut after two lines, a state
 * line from StateLabel, its icon and word in the state's tone, then its
 * facts if any, and the link), the download's buttons in a wrapping row,
 * its DescriptionList, then an UnderlineNav whose one tab, "Attempts",
 * counts the attempts. Its panel holds one DownloadAttempt card per
 * attempt, newest first, with only the newest open; past four, the older
 * ones wait behind a "Show N older attempts" button. A download with no
 * attempts yet shows a Blankslate instead.
 *
 * The surface sets the thumbnail's and the title's sizes; the pane sets
 * every button small. Every word and every button comes from the caller,
 * translated and formatted. The title is an `h2`, under the area header's
 * `h1`; the cards' and the blank slate's headings are `h3`. The title has
 * the id `<id>-title` and `tabindex="-1"`, so a view opening the pane can
 * move focus to it.
 *
 * **From the model.** `DownloadDetail.optionsFor(download, attempts, { id, surface, words, buttons })`
 * gives the options for a Download and its Attempts
 * (`src/app/models/download.js`, `attempt.js`): the view passes the
 * surface, the words, the formats and the download's buttons.
 *
 * **Attempts.** `attempts` takes DownloadAttempt options, each with its
 * `id`: the cards are keyed by it, so a card keeps its folding, and a
 * running one doesn't announce again, when the pane renders again. The
 * pane sets each card's `open`, true only for the newest. "Show N older
 * attempts" shows every older one at once, then goes, and the focus moves
 * to the fold row of the first card it showed.
 *
 * **Tabs.** The tab and its panel come from `tabsFor` and `panelsFor`, one
 * entry each per tab, in the same order: a tab for the document's metadata
 * is one more entry in each.
 *
 * @example
 * // from the model, on the popup, with the download's buttons
 * DownloadDetail.render(DownloadDetail.optionsFor(download, await download.attempts(), {
 *   id: `download-${download.id}`,
 *   surface: 'popup',
 *   words,
 *   buttons: [
 *     { variant: 'primary', slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } }, actions: { press: this.boundMethodToChildComponent('restart') } },
 *     { tag: 'a', attributes: { href: download.link, target: '_blank' }, slots: { default: 'Open the link', leadingVisual: { values: { name: 'external' } } } }
 *   ]
 * }))
 *
 * @example
 * // the same options, passed directly
 * DownloadDetail.render({
 *   id: `download-${download.id}`,
 *   surface: 'manager',
 *   values: { state: 'failed', format: 'PDF', navLabel: 'Download', attemptsLabel: 'Attempts', showOlderLabel: 'Show 2 older attempts' },
 *   slots: {
 *     title: 'Quarterly letter, Q3',
 *     state: 'Failed',
 *     stateFacts: '6 attempts',
 *     link: 'letters.example.org/2026/q3/quarterly-letter.pdf',
 *     details: { slots: { items: [{ slots: { term: 'Name', default: 'Quarterly letter, Q3' } }] } },
 *     attempts: download.attempts.map(attempt => ({ id: `attempt-${attempt.id}`, values: { state: attempt.state, … }, slots: { … } }))
 *   }
 * })
 *
 * @example
 * // queued, with no attempts yet
 * DownloadDetail.render({
 *   values: { state: 'queued', navLabel: 'Download', attemptsLabel: 'Attempts' },
 *   slots: {
 *     title, state: 'Queued', stateFacts: '2 downloads ahead', link, details,
 *     empty: { slots: { visual: { values: { name: 'clock' } }, heading: 'No attempts yet', description: 'It is waiting for its turn: 2 downloads are ahead of it.' } }
 *   }
 * })
 */
export default class DownloadDetail extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-6 tw:min-w-0 tw:text-ink')
    // Its look is the thumbnail's and the title's sizes, which the template passes them.
    this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })
    this.value('state', StimulusValueTypes.String, { default: 'queued', in: StateLabel.downloadStates })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.value('navLabel', StimulusValueTypes.String, { default: '' })
    this.value('attemptsLabel', StimulusValueTypes.String, { default: '' })
    this.value('showOlderLabel', StimulusValueTypes.String, { default: '' })
    // set by the pane itself: whether the user asked for the older attempts
    this.value('showingOlder', StimulusValueTypes.Boolean, { default: false })
    this.target('attempts')
    this.rendersOne('title', { required: true })
    // the state's word, then the facts after it, if any
    this.rendersOne('state', { required: true })
    this.rendersOne('stateFacts')
    this.rendersOne('link', { required: true })
    this.rendersMany('buttons', { component: Button })
    this.rendersOne('details', { component: DescriptionList, required: true })
    // DownloadAttempt options rather than a typed slot: the pane keys the cards by their id, which a typed slot hides.
    this.rendersMany('attempts')
    this.rendersOne('empty', { component: Blankslate })

    this.validates('tabsMustHaveTheirWords', 'attemptsMustHaveTheirIds', 'noAttemptsMustSaySo', 'olderAttemptsMustHaveTheirButton')
  }

  /**
   * The pane's options for a Download and its attempts. The model drives the
   * pane: its name, state and link head it; its details are its name, the
   * latest attempt's folder and configuration, the format the newest one to
   * read the document found, and when it was asked for; and each attempt that started is a card from
   * `DownloadAttempt.optionsFor`, newest first, keyed `<id>-attempt-<number>`.
   * A queued attempt has not started, so it has no card: with none started,
   * the blank slate shows. The view passes the surface, the words, the
   * formats and the download's buttons.
   *
   * @param {Download} download
   * @param {Attempt[]} attempts its attempts, from `download.attempts()`
   * @param {object} options
   * @param {string} options.id the pane's id, which its cards' ids start with
   * @param {string} [options.surface] `popup` (the default), `sidePanel` or `manager`
   * @param {DownloadDetailWords} options.words
   * @param {object[]} [options.buttons] Button options, the download's actions in the caller's order
   * @returns {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} the pane's
   *   options
   */
  static optionsFor (download, attempts, { id, surface = 'popup', words, buttons = [] }) {
    const newestFirst = attempts.toSorted((one, other) => other.number - one.number)
    const started = newestFirst.filter(attempt => attempt.state !== AttemptState.QUEUED)
    const latest = newestFirst.at(0) ?? null
    // the document's format, once an attempt read it: a retry that has not read it yet keeps the one before's
    const format = newestFirst.find(attempt => attempt.format !== null)?.format ?? null
    const folderPath = latest?.folderPath ?? download.folderPath
    const { details } = words
    const item = (term, value) => ({ slots: { term, default: value } })

    return {
      id,
      surface,
      values: {
        state: download.state,
        format: format === null ? '' : details.format.value(format),
        navLabel: words.nav,
        attemptsLabel: words.attempts,
        showOlderLabel: started.length > SHOWN_ATTEMPTS ? words.showOlder(started.length - SHOWN_ATTEMPTS) : ''
      },
      slots: {
        title: download.name,
        state: words.attempt.states[download.state],
        stateFacts: words.stateFacts({ state: download.state, attempts: started.length, folderPath }),
        link: download.link,
        buttons,
        details: {
          slots: {
            items: [
              item(details.name, download.name),
              folderPath === null ? null : item(details.folder, folderPath),
              format === null ? null : item(details.format.term, details.format.value(format)),
              latest === null ? null : item(details.configuration.term, details.configuration.value(latest.configuration)),
              item(details.requested.term, details.requested.value(download.requestedAt))
            ].filter(Boolean)
          }
        },
        attempts: started.map(attempt => ({ ...DownloadAttempt.optionsFor(attempt, { words: words.attempt }), id: `${id}-attempt-${attempt.number}` })),
        empty: started.length === 0
          ? { slots: { visual: { values: { name: 'clock' } }, heading: words.empty.heading, description: words.empty.description } }
          : null
      }
    }
  }

  /**
   * The tab list's name and the tab's words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static tabsMustHaveTheirWords ({ navLabel, attemptsLabel }) {
    return navLabel.trim() !== '' && attemptsLabel.trim() !== ''
  }

  /**
   * The cards are keyed by their id.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static attemptsMustHaveTheirIds ({ slots }) {
    return slots.attempts.every(attempt => Boolean(attempt.id))
  }

  /**
   * An empty panel says why it is empty.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static noAttemptsMustSaySo ({ slots }) {
    return slots.attempts.length > 0 || Boolean(slots.empty)
  }

  /**
   * Past four attempts, the button that shows the older ones has its words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static olderAttemptsMustHaveTheirButton ({ slots, showOlderLabel }) {
    return slots.attempts.length <= SHOWN_ATTEMPTS || showOlderLabel.trim() !== ''
  }

  /**
   * The document's heading, the buttons and the details, then the tabs.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${DownloadDetail.headingFor(this)}
      ${DownloadDetail.buttonsFor(this)}
      ${this.slots.details.render({ size: 'small' })}
      ${UnderlineNav.render({
        id: `${this.id}-nav`,
        values: { label: this.navLabel },
        slots: { tabs: DownloadDetail.tabsFor(this), panels: DownloadDetail.panelsFor(this) }
      })}`
  }

  /**
   * The thumbnail, then the title, the state line and the link.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static headingFor (detail) {
    const { title, state, stateFacts, link } = detail.slots
    return html`
      <div class="tw:flex tw:gap-4">
        ${DocumentThumbnail.render({ size: THUMBNAIL_SIZES[detail.surface], classes: 'tw:shrink-0', values: { format: detail.format } })}
        <div class="tw:flex tw:flex-col tw:gap-1.5 tw:min-w-0">
          ${Heading.render({ tag: 'h2', id: `${detail.id}-title`, attributes: { tabindex: '-1' }, size: TITLE_SIZES[detail.surface], classes: 'tw:line-clamp-2 tw:wrap-break-word', slots: { default: title } })}
          ${ListItemDescription.render({ ...StateLabel.forDownload(detail.state).descriptionWith({ word: state, facts: stateFacts }), wrap: true })}
          ${Text.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', classes: 'tw:wrap-anywhere', slots: { default: link } })}
        </div>
      </div>`
  }

  /**
   * The buttons, small, in the caller's order, in a row that wraps; no row
   * without buttons, so the gap above the details stays one.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult | typeof nothing}
   */
  static buttonsFor (detail) {
    const { buttons } = detail.slots
    if (buttons.length === 0) return nothing
    // A button keeps no state of its own, so it can follow its place rather than a key.
    return html`<div class="tw:flex tw:flex-wrap tw:gap-2">${buttons.map(button => button.render({ size: 'small' }))}</div>`
  }

  /**
   * UnderlineNavTab options, one per tab, in the panels' order.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {object[]}
   */
  static tabsFor (detail) {
    return [{ slots: { default: detail.attemptsLabel, counter: { values: { count: detail.slots.attempts.length } } } }]
  }

  /**
   * UnderlineNavPanel options, one per tab, in the tabs' order.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {object[]}
   */
  static panelsFor (detail) {
    return [{ slots: { default: DownloadDetail.attemptsFor(detail) } }]
  }

  /**
   * The cards 24px apart, newest first: past four, the older ones hidden
   * and the button that shows them. With no attempts, the blank slate.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static attemptsFor (detail) {
    const { attempts, empty } = detail.slots
    if (attempts.length === 0) return empty.render({ border: true, values: { headingTag: 'h3' } })

    const folded = attempts.length > SHOWN_ATTEMPTS && !detail.showingOlder
    // One keyed list, the older cards hidden rather than left out, so a card keeps its element when a newer attempt
    // pushes it past the fourth.
    const cards = repeat(attempts, attempt => attempt.id, (attempt, index) => DownloadAttempt.render({
      ...attempt,
      values: { ...attempt.values, open: index === 0, headingTag: 'h3' },
      attributes: { ...attempt.attributes, hidden: folded && index >= SHOWN_ATTEMPTS }
    }))
    const column = detail.htmlTag('div', { classes: 'tw:flex tw:flex-col tw:gap-6', stimulus: [detail.stimulus.target('attempts')] })
    const showOlder = folded
      ? Button.render({
        variant: 'invisible',
        size: 'small',
        classes: 'tw:self-start',
        slots: { default: detail.showOlderLabel, leadingVisual: { values: { name: 'chevron-down' } } },
        actions: { press: detail.boundMethodToChildComponent('showOlder') }
      })
      : nothing
    return column.render(html`${cards}${showOlder}`)
  }

  /** "Show N older attempts" was pressed. */
  showOlder () {
    this.showingOlderValue = true
  }

  /**
   * Once the older cards show, the focus goes to the first one's fold row:
   * the button that had it is gone. Stimulus also calls it while
   * connecting, with no previous value, when nothing was pressed.
   *
   * @param {boolean} showing
   * @param {boolean | undefined} wasShowing
   */
  showingOlderValueChanged (showing, wasShowing) {
    if (!showing || wasShowing !== false) return
    // The column holds the cards, then the button; a card's first button that says whether it is expanded is its
    // fold row, since its header has none.
    this.attemptsTarget.children[SHOWN_ATTEMPTS].querySelector('button[aria-expanded]')?.focus()
  }
}
