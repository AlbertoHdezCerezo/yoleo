import { AttemptState } from '../../models/attempt_states.js'
import { BaseComponent, html, nothing, repeat, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { ListItemDescriptionComponent } from '../../../lib/ui_framework/components/list_item_description_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { UnderlineNavComponent } from '../../../lib/ui_framework/components/underline_nav_component.js'
import { DownloadAttemptComponent } from './download_attempt_component.js'

/** How many attempts show before "Show N older attempts". */
const SHOWN_ATTEMPTS = 4

/** @typedef {import('../../models/download.js').Download} Download */
/** @typedef {import('../../models/attempt.js').Attempt} Attempt */
/** @typedef {import('../../../lib/logging/index.js').Log} Log */

/**
 * The words the pane shows for a Download, translated and formatted by the
 * view (CU-1). Times are ISO 8601.
 *
 * @typedef {object} DownloadDetailWords
 * @property {string} nav the tab list's name
 * @property {string} attempts the Attempts tab's words
 * @property {(count: number) => string} showOlder the button's words for the older attempts ("Show 2 older
 *   attempts")
 * @property {(facts: { state: string, attempts: number, folderPath: string | null }) => string} stateFacts what
 *   follows the state's word ("2 attempts"): its state, how many attempts started, and the latest one's folder
 * @property {{ name: string, folder: string, format: { term: string, value: (format: string) => string }, configuration: { term: string, value: (configuration: object) => string }, requested: { term: string, value: (at: string) => string } }} details
 *   the DescriptionList's terms and the words of its values; the format also labels the thumbnail ("PDF")
 * @property {{ heading: string, description: string }} empty the blank slate while no attempt has started
 * @property {import('./download_attempt_component.js').DownloadAttemptWords} attempt each card's words; its
 *   `states` also word the download's state, queued included
 */

/**
 * The Manager's download detail pane, for ListDetailLayout's detail slot:
 * the document's heading (a DocumentThumbnail, the title, a state line
 * from StateLabel, its icon and word in the state's tone, then its facts,
 * and the link), its DescriptionList, then an UnderlineNav
 * whose one tab, "Attempts", counts the attempts. Its panel holds one
 * DownloadAttempt card per attempt, newest first, with only the newest open;
 * past four, the older ones wait behind a "Show N older attempts" button. A
 * download with no attempts yet shows a Blankslate instead. It has no
 * actions of its own: they live in the area's header.
 *
 * Every word comes from the caller, translated and formatted. The title is
 * an `h2`, under the area header's `h1`; the cards' and the blank slate's
 * headings are `h3`.
 *
 * **From the model.** `DownloadDetail.optionsFor(download, attempts, { logs, id, words })`
 * gives the options for a Download, its Attempts and their logs
 * (`src/app/models/download.js`, `attempt.js`): the view passes the words
 * and the formats.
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
 * // from the model
 * const attempts = await download.attempts()
 * const logs = new Map(await Promise.all(attempts.map(async attempt => [attempt.id, await attempt.logs()])))
 * DownloadDetail.render(DownloadDetail.optionsFor(download, attempts, { logs, id: `download-${download.id}`, words }))
 *
 * @example
 * // the same options, passed directly
 * DownloadDetail.render({
 *   id: `download-${download.id}`,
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
export class DownloadDetailComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-6 tw:min-w-0 tw:text-ink')
    this.value('state', StimulusValueTypes.String, { default: 'queued', in: StateLabel.downloadStates })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.value('navLabel', StimulusValueTypes.String, { default: '' })
    this.value('attemptsLabel', StimulusValueTypes.String, { default: '' })
    this.value('showOlderLabel', StimulusValueTypes.String, { default: '' })
    // set by the pane itself: whether the user asked for the older attempts
    this.value('showingOlder', StimulusValueTypes.Boolean, { default: false })
    this.target('attempts')
    this.rendersOne('title', { required: true })
    // the state's word, then the facts after it
    this.rendersOne('state', { required: true })
    this.rendersOne('stateFacts', { required: true })
    this.rendersOne('link', { required: true })
    this.rendersOne('details', { component: DescriptionListComponent, required: true })
    // DownloadAttempt options rather than a typed slot: the pane keys the cards by their id, which a typed slot hides.
    this.rendersMany('attempts')
    this.rendersOne('empty', { component: BlankslateComponent })

    this.validates('tabsMustHaveTheirWords', 'attemptsMustHaveTheirIds', 'noAttemptsMustSaySo', 'olderAttemptsMustHaveTheirButton')
  }

  /**
   * The pane's options for a Download and its attempts. The model drives the
   * pane: its name, state and link head it; its details are its name, the
   * latest attempt's folder and configuration, the format the newest one to
   * read the document found, and when it was asked for; and each attempt that started is a card from
   * `DownloadAttempt.optionsFor`, newest first, keyed `<id>-attempt-<number>`.
   * A queued attempt has not started, so it has no card: with none started,
   * the blank slate shows. The view passes the words and the formats.
   *
   * @param {Download} download
   * @param {Attempt[]} attempts its attempts, from `download.attempts()`
   * @param {object} options
   * @param {Map<string, Log[]>} options.logs each attempt's logs, oldest first (`attempt.logs()`), by its id; none
   *   for an attempt it does not hold
   * @param {string} options.id the pane's id, which its cards' ids start with
   * @param {DownloadDetailWords} options.words
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} the pane's
   *   options
   */
  static optionsFor (download, attempts, { logs, id, words }) {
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
        attempts: started.map(attempt => ({
          ...DownloadAttemptComponent.optionsFor(attempt, { logs: logs.get(attempt.id) ?? [], words: words.attempt }),
          id: `${id}-attempt-${attempt.number}`
        })),
        empty: started.length === 0
          ? { slots: { visual: { values: { name: 'clock' } }, heading: words.empty.heading, description: words.empty.description } }
          : null
      }
    }
  }

  /**
   * The tab list's name and the tab's words.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static tabsMustHaveTheirWords ({ navLabel, attemptsLabel }) {
    return navLabel.trim() !== '' && attemptsLabel.trim() !== ''
  }

  /**
   * The cards are keyed by their id.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static attemptsMustHaveTheirIds ({ slots }) {
    return slots.attempts.every(attempt => Boolean(attempt.render().id))
  }

  /**
   * An empty panel says why it is empty.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static noAttemptsMustSaySo ({ slots }) {
    return slots.attempts.length > 0 || slots.empty.hasContent
  }

  /**
   * Past four attempts, the button that shows the older ones has its words.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static olderAttemptsMustHaveTheirButton ({ slots, showOlderLabel }) {
    return slots.attempts.length <= SHOWN_ATTEMPTS || showOlderLabel.trim() !== ''
  }

  /**
   * The document's heading and details, then the tabs.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${DownloadDetailComponent.headingFor(this)}
      ${this.slots.details.render({ size: 'small' })}
      ${UnderlineNavComponent.render({
        id: `${this.id}-nav`,
        values: { label: this.navLabel },
        slots: { tabs: DownloadDetailComponent.tabsFor(this), panels: DownloadDetailComponent.panelsFor(this) }
      })}`
  }

  /**
   * The thumbnail, then the title, the state line and the link.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static headingFor (detail) {
    const { title, state, stateFacts, link } = detail.slots
    return html`
      <div class="tw:flex tw:gap-4">
        ${DocumentThumbnailComponent.render({ size: 'medium', classes: 'tw:shrink-0', values: { format: detail.format } })}
        <div class="tw:flex tw:flex-col tw:gap-1.5 tw:min-w-0">
          ${HeadingComponent.render({ tag: 'h2', size: 'small', slots: { default: title.render() } })}
          ${ListItemDescriptionComponent.render({ ...StateLabel.forDownload(detail.state).descriptionWith({ word: state.render(), facts: stateFacts.render() }), wrap: true })}
          ${TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', classes: 'tw:wrap-anywhere', slots: { default: link.render() } })}
        </div>
      </div>`
  }

  /**
   * UnderlineNavTab options, one per tab, in the panels' order.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {object[]}
   */
  static tabsFor (detail) {
    return [{ slots: { default: detail.attemptsLabel, counter: { values: { count: detail.slots.attempts.length } } } }]
  }

  /**
   * UnderlineNavPanel options, one per tab, in the tabs' order.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {object[]}
   */
  static panelsFor (detail) {
    return [{ slots: { default: DownloadDetailComponent.attemptsFor(detail) } }]
  }

  /**
   * The cards 24px apart, newest first: past four, the older ones hidden
   * and the button that shows them. With no attempts, the blank slate.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static attemptsFor (detail) {
    // each attempt is a DownloadAttempt's options, which the cards complete
    const attempts = detail.slots.attempts.map(attempt => attempt.render())
    if (attempts.length === 0) return detail.slots.empty.render({ border: true, values: { headingTag: 'h3' } })

    const folded = attempts.length > SHOWN_ATTEMPTS && !detail.showingOlder
    // One keyed list, the older cards hidden rather than left out, so a card keeps its element when a newer attempt
    // pushes it past the fourth.
    const cards = repeat(attempts, attempt => attempt.id, (attempt, index) => DownloadAttemptComponent.render({
      ...attempt,
      values: { ...attempt.values, open: index === 0, headingTag: 'h3' },
      attributes: { ...attempt.attributes, hidden: folded && index >= SHOWN_ATTEMPTS }
    }))
    const column = detail.htmlTag('div', { classes: 'tw:flex tw:flex-col tw:gap-6', stimulus: [detail.stimulus.target('attempts')] })
    const showOlder = folded
      ? ButtonComponent.render({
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
