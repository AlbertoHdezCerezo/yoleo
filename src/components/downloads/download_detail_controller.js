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
 * Every word comes from the caller, translated and formatted, until the
 * Download model exists (#246). The title is an `h2`, under the area
 * header's `h1`; the cards' and the blank slate's headings are `h3`.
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
export default class DownloadDetail extends BaseComponent {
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
    this.rendersOne('details', { component: DescriptionList, required: true })
    // DownloadAttempt options rather than a typed slot: the pane keys the cards by their id, which a typed slot hides.
    this.rendersMany('attempts')
    this.rendersOne('empty', { component: Blankslate })

    this.validates('tabsMustHaveTheirWords', 'attemptsMustHaveTheirIds', 'noAttemptsMustSaySo', 'olderAttemptsMustHaveTheirButton')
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
   * The document's heading and details, then the tabs.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${DownloadDetail.headingFor(this)}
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
        ${DocumentThumbnail.render({ size: 'medium', classes: 'tw:shrink-0', values: { format: detail.format } })}
        <div class="tw:flex tw:flex-col tw:gap-1.5 tw:min-w-0">
          ${Heading.render({ tag: 'h2', size: 'small', slots: { default: title } })}
          ${ListItemDescription.render({ ...StateLabel.forDownload(detail.state).descriptionWith({ word: state, facts: stateFacts }), wrap: true })}
          ${Text.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', classes: 'tw:wrap-anywhere', slots: { default: link } })}
        </div>
      </div>`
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
