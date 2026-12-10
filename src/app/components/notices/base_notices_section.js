import { contextOf } from '../../context/provided_context.js'
import { CONNECTED, NO_ACCESS, NOT_CONNECTED } from '../../events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../managers/cloud/connectivity_check_manager.js'
import * as NoticesManagers from '../../managers/notices/index.js'
import { Notice } from '../../models/notice.js'
import { FollowUpAction, NoticeFollowUp } from '../../models/notice_follow_up.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'
import { ConfirmationDialogComponent } from '../../../lib/ui_framework/components/confirmation_dialog_component.js'
import { TimeFormat } from '../../../lib/utils/time_format.js'
import { ListCountBarComponent } from '../../../lib/ui_framework/components/list_count_bar_component.js'
import { SearchFilterBarComponent } from '../../../lib/ui_framework/components/search_filter_bar_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { TimelineComponent } from '../../../lib/ui_framework/components/timeline_component.js'
import { ToastComponent } from '../../../lib/ui_framework/components/toast_component.js'
import { NoticeDetailComponent } from './notice_detail_component.js'
import NoticeEntry from './notice_entry.js'

/** @typedef {ReturnType<Notice['toObject']>} NoticeRecord a Notice's `toObject()`, as the view's values hold it */
/** @typedef {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} RenderArguments */

const PENDING = 'pending'
const LOADED = 'loaded'
const FAILED = 'failed'
const CHECKING = 'checking'
/** What screen readers hear while "Check the connection" runs. */
const CHECKING_ANNOUNCEMENT = 'Checking the connection'
/** What the Toast says once the check is done, by the state it found. */
const CHECK_SENTENCES = Object.freeze({
  [CONNECTED]: 'Connected to the reMarkable cloud.',
  [NOT_CONNECTED]: 'Still not connected to the reMarkable cloud.',
  [NO_ACCESS]: 'YoLeo has lost access to your reMarkable account.'
})

const ANY_TIME = 'any'
const TODAY = 'today'
const LAST_7_DAYS = 'last7Days'
const DAYS_IN_A_WEEK = 7

const TIMES = new TimeFormat()

/** Each kind's word, in its entry, its details and the Filter menu (decision 1: "Failed", never "Failure"). */
const KIND_WORDS = Object.freeze({
  onYourRemarkable: 'On your reMarkable',
  failed: 'Failed',
  downloadsWaiting: 'Downloads waiting',
  connection: 'Connection',
  nearing50Days: 'Nearing 50 days',
  accessWithdrawn: 'Access withdrawn'
})

const WHEN_WORDS = Object.freeze({ [ANY_TIME]: 'Any time', [TODAY]: 'Today', [LAST_7_DAYS]: 'Last 7 days' })

/** Why an action could not be done (SH-1): its notice was gone, or something else went wrong. */
const GONE_SENTENCE = 'That notice is no longer there.'
const FAILED_SENTENCE = 'YoLeo could not do that. Try again.'

/** A follow-up's words, by the notice's kind: the same follow-up reads as what the notice is about. */
const FOLLOW_UP_LABELS = Object.freeze({
  onYourRemarkable: 'Open in Documents',
  failed: 'Open the download',
  downloadsWaiting: 'Resume',
  connection: 'Check the connection',
  nearing50Days: 'Open the document',
  accessWithdrawn: 'Pair again'
})

/** The details' follow-up button's icon, by what it does; Pair again has none. The entry's arrow is NoticeEntry's. */
const FOLLOW_UP_ICONS = Object.freeze({
  [FollowUpAction.OPEN_DOCUMENT]: 'file',
  [FollowUpAction.OPEN_DOWNLOAD]: 'list',
  [FollowUpAction.RESUME]: 'play',
  [FollowUpAction.CHECK_CONNECTION]: 'cloud-off'
})

/**
 * What the popup's, the side panel's and the Manager's Notices sections
 * share: what YoLeo has to tell the user (UC51–UC54, UC65, UC66). It finds
 * its page's application context when it connects, lists the notices
 * through the page manager `Notices.List`, shows the ones the background
 * records (`Notice.Events.NoticeCreated`, published as one is saved) and
 * runs the user's actions through the Notices page managers, changing its
 * list with what they did. Another open page sees those changes when it
 * lists the notices again. It is not a component of its own: the registry
 * only takes `*_component.js` files.
 *
 * Each surface's section extends it, says which surface it draws
 * (`surface`) and declares its `switchSection` action, and draws a
 * `Layout.Section` from the parts here: the section header ("Mark all as
 * read" while any is unread, and More), the not-connected Banner, the
 * SearchFilterBar, the count and the timeline of notices, newest first,
 * grouped by day; and the open notice's details, which each surface places
 * its own way (the popup's drill-in, the side panel's "Selected" block, the
 * Manager's pane). Notices are never selected for a batch (#285). The
 * layout gives the cloud's state and the notice to open (`item`), and
 * switches sections on `switchSection` (docs/design/pages.md, "The
 * sections' contract").
 */
export class BaseNoticesSection extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // fills the frame's main, as the Section in it does
    this.classes('tw:flex-1 tw:flex tw:flex-col tw:min-h-0')

    // from the layout; item is the notice open, first the page's address's, then the one the user opens
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    this.value('item', StimulusValueTypes.String, { default: '' })

    // the section's own state
    this.value('phase', StimulusValueTypes.String, { default: PENDING, in: [PENDING, LOADED, FAILED] })
    this.value('notices', StimulusValueTypes.Array, { default: [] })
    this.value('query', StimulusValueTypes.String, { default: '' })
    this.value('unreadOnly', StimulusValueTypes.Boolean, { default: false })
    this.value('kinds', StimulusValueTypes.Array, { default: [] })
    this.value('when', StimulusValueTypes.String, { default: ANY_TIME, in: [ANY_TIME, TODAY, LAST_7_DAYS] })
    this.value('confirming', StimulusValueTypes.Boolean, { default: false })
    this.value('toastMessage', StimulusValueTypes.String, { default: '' })
    this.value('toastVariant', StimulusValueTypes.String, { default: 'default', in: ['default', 'danger'] })
    this.value('status', StimulusValueTypes.String, { default: '' })
  }

  /** @returns {string} the surface it draws, as Section and NoticeDetail name it */
  static get surface () {
    throw new Error(`${this.name} must say which surface it draws`)
  }

  /** @type {import('../../context/provided_context.js').ApplicationContext} the page's, found on connect */
  #applicationContext
  /** @type {Array<() => void>} */
  #unsubscribes = []
  /** @type {string|null} the element to focus once the view renders again */
  #focusAfterRender = null

  /**
   * Finds the context, follows the notices the background records, and
   * lists them. A failure to list shows the failed state.
   */
  connect () {
    this.#applicationContext = contextOf(this.element)
    this.#unsubscribes = [Notice.Events.NoticeCreated.subscribe(this.#applicationContext, ({ notice }) => this.#added(notice.toObject()))]
    this.load()
  }

  /** Stops following the notices the background records. */
  disconnect () {
    this.#unsubscribes.forEach(unsubscribe => unsubscribe())
    this.#unsubscribes = []
  }

  // --- The parts --------------------------------------------------------

  /**
   * @param {RenderArguments} view
   * @returns {object|null} the not-connected Banner's options, when the cloud is not connected
   */
  static bannerFor (view) {
    return view.cloudState === 'notConnected'
      ? { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } }
      : null
  }

  /**
   * @param {RenderArguments} view
   * @returns {NoticeRecord|undefined} the notice whose details show
   */
  static openNoticeOf (view) {
    return view.item ? view.notices.find(({ id }) => id === view.item) : undefined
  }

  /**
   * The notices the search and the filters leave, newest first (UC52).
   *
   * @param {{ notices: NoticeRecord[], query: string, unreadOnly: boolean, kinds: string[], when: string }} view
   *   the render arguments, or the live view's values
   * @returns {NoticeRecord[]}
   */
  static shownOf ({ notices, query, unreadOnly, kinds, when }) {
    const words = query.trim().toLocaleLowerCase()
    return notices.filter(notice =>
      (words === '' || `${notice.title}\n${notice.message}`.toLocaleLowerCase().includes(words)) &&
      (!unreadOnly || !notice.read) &&
      (kinds.length === 0 || kinds.includes(notice.kind)) &&
      BaseNoticesSection.happenedIn(when, notice.at))
  }

  /**
   * @param {string} when the When filter's choice
   * @param {string} at an ISO time
   * @returns {boolean} whether it falls in the choice, in calendar days of the user's time zone
   */
  static happenedIn (when, at) {
    if (when === TODAY) return TIMES.daysAgo(at) === 0
    if (when === LAST_7_DAYS) return TIMES.daysAgo(at) < DAYS_IN_A_WEEK
    return true
  }

  /**
   * @param {number} shown
   * @param {number} total
   * @returns {string} "7 notices", or "1 of 7 notices" while a search or filter leaves out some
   */
  static countLabelOf (shown, total) {
    const notices = total === 1 ? 'notice' : 'notices'
    return shown === total ? `${total} ${notices}` : `${shown} of ${total} ${notices}`
  }

  /**
   * "Notices", "Mark all as read" while any is unread, and More.
   *
   * @param {RenderArguments} view
   * @returns {object} SectionHeader options
   */
  static headerFor (view) {
    const unread = view.notices.some(({ read }) => !read)
    const removeAll = view.notices.length > 0
      ? { variant: 'danger', slots: { default: 'Remove all notices…' }, actions: { select: view.boundMethodToChildComponent('askToRemoveAll') } }
      : { variant: 'danger', inactive: true, slots: { default: 'Remove all notices…', description: 'There are no notices.' } }
    return {
      id: BaseNoticesSection.headerIdOf(view.id),
      values: { menuLabel: 'More' },
      slots: {
        title: 'Notices',
        buttons: unread
          ? [{ variant: 'invisible', slots: { default: 'Mark all as read' }, actions: { press: view.boundMethodToChildComponent('markAllAsRead') } }]
          : [],
        menu: { slots: { groups: [{ slots: { items: [removeAll] } }] } }
      }
    }
  }

  /**
   * @param {string} viewId
   * @returns {string} the id of the SectionHeader; its title, `<header id>-title`, takes focus when what had it is gone
   */
  static headerIdOf (viewId) {
    return `${viewId}-header`
  }

  /**
   * The popup's drill-in header: "Notice", with Back to the list.
   *
   * @param {RenderArguments} view
   * @returns {object} SectionHeader options
   */
  static drillInHeaderFor (view) {
    return {
      id: BaseNoticesSection.headerIdOf(view.id),
      slots: {
        title: 'Notice',
        back: { id: `${view.id}-back`, values: { label: 'Back to notices' }, actions: { press: view.boundMethodToChildComponent('closeDetails') } }
      }
    }
  }

  /**
   * The side panel's pinned block: "Selected", Close, and the details.
   *
   * @param {RenderArguments} view
   * @param {NoticeRecord} notice
   * @returns {object} SidePanelPinnedArea options
   */
  static pinnedFor (view, notice) {
    return {
      slots: {
        eyebrow: 'Selected',
        close: { values: { label: 'Close details' }, actions: { press: view.boundMethodToChildComponent('closeDetails') } },
        default: BaseNoticesSection.detailFor(view, notice)
      }
    }
  }

  /**
   * The list's column: the SearchFilterBar, then, by phase, the list with
   * its count, or the state that takes its place.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static listColumnFor (view) {
    if (view.phase === FAILED) {
      return BaseNoticesSection.blankslateFor({
        variant: 'danger',
        slots: {
          visual: { values: { name: 'cloud-off' } },
          heading: 'Your notices could not load',
          primaryAction: { slots: { default: 'Try again' }, actions: { press: view.boundMethodToChildComponent('load') } }
        }
      })
    }
    if (view.phase === LOADED && view.notices.length === 0) {
      return BaseNoticesSection.blankslateFor({
        slots: {
          visual: { values: { name: 'bell' } },
          heading: 'No notices',
          description: 'YoLeo tells you here what happened while you were away.'
        }
      })
    }

    const shown = BaseNoticesSection.shownOf(view)
    const list = view.phase === LOADED && shown.length === 0
      ? BaseNoticesSection.blankslateFor({
        slots: {
          visual: { values: { name: 'search' } },
          heading: 'No notices match',
          primaryAction: { slots: { default: 'Clear search and filters' }, actions: { press: view.boundMethodToChildComponent('clearSearchAndFilters') } }
        }
      })
      : html`
        ${view.phase === LOADED ? ListCountBarComponent.render({ values: { countLabel: BaseNoticesSection.countLabelOf(shown.length, view.notices.length) } }) : nothing}
        ${TimelineComponent.render({
          id: `${view.id}-list`,
          attributes: { tabindex: '-1' },
          aria: { label: 'Notices' },
          values: { busy: view.phase === PENDING },
          slots: { groups: BaseNoticesSection.daysOf(view, shown) }
        })}`
    return html`${BaseNoticesSection.searchFilterBarFor(view)}${list}`
  }

  /**
   * @param {object} options Blankslate options
   * @returns {import('lit-html').TemplateResult} the Blankslate, centred in the list's area
   */
  static blankslateFor (options) {
    return html`<div class="tw:flex tw:min-h-full tw:flex-col tw:justify-center tw:px-8 tw:py-10">${BlankslateComponent.render(options)}</div>`
  }

  /**
   * The search field and the Filter menu (Nm04): "Unread only", the kinds and
   * when, each with its count, and a token for each filter on.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static searchFilterBarFor (view) {
    const select = view.boundMethodToChildComponent('filterChanged')
    const unreadCount = view.notices.filter(({ read }) => !read).length
    const countOf = kind => view.notices.filter(notice => notice.kind === kind).length
    const groups = [
      {
        values: { selectionVariant: 'multiple' },
        slots: {
          items: [{
            values: { selected: view.unreadOnly },
            data: { filter: 'unread' },
            slots: { default: 'Unread only', trailingText: String(unreadCount) },
            actions: { select }
          }]
        }
      },
      {
        values: { selectionVariant: 'multiple' },
        slots: {
          title: 'Kind',
          items: StateLabel.noticeKinds.map(kind => ({
            values: { selected: view.kinds.includes(kind) },
            data: { filter: 'kind', kind },
            slots: { default: KIND_WORDS[kind], trailingText: String(countOf(kind)) },
            actions: { select }
          }))
        }
      },
      {
        values: { selectionVariant: 'single' },
        slots: {
          title: 'When',
          items: [ANY_TIME, TODAY, LAST_7_DAYS].map(when => ({
            values: { selected: view.when === when },
            data: { filter: 'when', when },
            slots: { default: WHEN_WORDS[when] },
            actions: { select }
          }))
        }
      }
    ]
    return SearchFilterBarComponent.render({
      values: { searchLabel: 'Search notices', query: view.query, filterLabel: 'Filter', clearLabel: 'Clear filters' },
      slots: { menu: { slots: { groups } }, tokens: BaseNoticesSection.tokensFor(view) },
      actions: {
        search: view.boundMethodToChildComponent('searchChanged'),
        clear: view.boundMethodToChildComponent('clearFilters')
      }
    })
  }

  /**
   * @param {RenderArguments} view
   * @returns {object[]} Label options, one per filter on, in the menu's order
   */
  static tokensFor (view) {
    const remove = view.boundMethodToChildComponent('removeFilter')
    const token = (word, data) => ({ data, values: { removeLabel: `Remove filter: ${word}` }, slots: { default: word }, actions: { remove } })
    return [
      ...(view.unreadOnly ? [token('Unread only', { filter: 'unread' })] : []),
      ...view.kinds.map(kind => token(KIND_WORDS[kind], { filter: 'kind', kind })),
      ...(view.when !== ANY_TIME ? [token(WHEN_WORDS[view.when], { filter: 'when' })] : [])
    ]
  }

  /**
   * The notices shown, newest first, grouped by the day they happened, in
   * the user's time zone: "Today", "Yesterday", then the weekday and date.
   *
   * @param {RenderArguments} view
   * @param {NoticeRecord[]} shown
   * @returns {object[]} TimelineGroup options, one per day
   */
  static daysOf (view, shown) {
    return shown.reduce((days, notice) => {
      const heading = TIMES.day(notice.at)
      const entry = BaseNoticesSection.entryFor(view, notice)
      const last = days.at(-1)
      if (last?.slots.heading === heading) last.slots.items.push(entry)
      else days.push({ slots: { heading, items: [entry] } })
      return days
    }, [])
  }

  /**
   * One notice's entry on the timeline: the open one `current` where its
   * details show beside the timeline.
   *
   * @param {RenderArguments} view
   * @param {NoticeRecord} notice
   * @returns {object} TimelineItem options
   */
  static entryFor (view, notice) {
    const follow = view.boundMethodToChildComponent('follow')
    const label = FOLLOW_UP_LABELS[notice.kind]
    const checking = BaseNoticesSection.isCheckingFor(view, notice)
    const entry = NoticeEntry.forNotice(notice.kind).itemWith({
      id: BaseNoticesSection.entryIdOf(view.id, notice.id),
      datetime: notice.at,
      time: TIMES.clock(notice.at),
      title: notice.title,
      sentence: notice.message,
      unread: notice.read ? '' : 'Unread',
      current: notice.id === view.item,
      follow: { label, press: follow, loading: checking, loadingAnnouncement: checking ? CHECKING_ANNOUNCEMENT : '' },
      actions: notice.read ? {} : { markAsRead: { label: 'Mark as read', press: view.boundMethodToChildComponent('markAsRead') } },
      menu: {
        label: 'More actions',
        groups: [
          { slots: { items: [{ slots: { default: label }, actions: { select: follow } }] } },
          { slots: { items: [{ variant: 'danger', slots: { default: 'Remove' }, actions: { select: view.boundMethodToChildComponent('remove') } }] } }
        ]
      },
      open: view.boundMethodToChildComponent('showDetails')
    })
    return { ...entry, data: { noticeId: notice.id } }
  }

  /**
   * @param {RenderArguments} view
   * @param {NoticeRecord} notice
   * @returns {boolean} whether the notice's "Check the connection" is running
   */
  static isCheckingFor (view, notice) {
    return NoticeFollowUp.forNotice(notice).action === FollowUpAction.CHECK_CONNECTION && view.cloudState === CHECKING
  }

  /**
   * @param {string} viewId
   * @param {string} noticeId
   * @returns {string} the id of the notice's entry; its title is `<entry id>-title`
   */
  static entryIdOf (viewId, noticeId) {
    return `${viewId}-notice-${noticeId}`
  }

  /**
   * The open notice in full: its follow-up, "Try again" for a failed one,
   * and Remove.
   *
   * @param {RenderArguments} view
   * @param {NoticeRecord} notice
   * @returns {import('lit-html').TemplateResult}
   */
  static detailFor (view, notice) {
    const followUp = NoticeFollowUp.forNotice(notice)
    const button = (word, iconName, options) => ({ ...options, slots: { default: word, ...(iconName && { leadingVisual: { values: { name: iconName } } }) } })
    return NoticeDetailComponent.render({
      id: `${view.id}-detail`,
      surface: view.definition.owner.surface,
      data: { noticeId: notice.id },
      values: { kind: notice.kind },
      slots: {
        title: notice.title,
        kind: KIND_WORDS[notice.kind],
        time: TIMES.format(notice.at),
        message: notice.message,
        buttons: [
          button(FOLLOW_UP_LABELS[notice.kind], FOLLOW_UP_ICONS[followUp.action], {
            variant: 'primary',
            loading: BaseNoticesSection.isCheckingFor(view, notice),
            values: { loadingAnnouncement: CHECKING_ANNOUNCEMENT },
            actions: { press: view.boundMethodToChildComponent('follow') }
          }),
          ...(notice.kind === 'failed' ? [button('Try again', 'retry', { actions: { press: view.boundMethodToChildComponent('tryAgain') } })] : []),
          button('Remove', 'trash', { variant: 'invisible', actions: { press: view.boundMethodToChildComponent('remove') } })
        ]
      }
    })
  }

  /**
   * What sits over the content on every surface: the Toast, the
   * confirmation to remove all, and the status region for what the user
   * did not do directly.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static overlaysFor (view) {
    return html`
      ${ToastComponent.render({
        variant: view.toastVariant,
        values: { message: view.toastMessage, dismissLabel: 'Dismiss' },
        actions: { hide: view.boundMethodToChildComponent('clearToast') }
      })}
      ${ConfirmationDialogComponent.render({
        values: { open: view.confirming },
        slots: {
          heading: 'Remove all notices?',
          subtitle: 'They can’t be brought back.',
          cancelButton: 'Keep them',
          confirmButton: 'Remove all'
        },
        actions: { confirm: view.boundMethodToChildComponent('removeAll'), close: view.boundMethodToChildComponent('stopAsking') }
      })}
      ${view.htmlTag('span', { attributes: { role: 'status' }, classes: 'tw:sr-only' }).render(view.status)}`
  }

  // --- Loading and following ---------------------------------------------

  /** Lists the notices, on connect and from the failed state's "Try again". */
  load () {
    this.#run('listing the notices', () => this.#list())
  }

  /** The busy timeline, then the entries, or the failed state. */
  async #list () {
    this.phaseValue = PENDING
    this.statusValue = 'Loading notices'
    let notices
    try {
      notices = await NoticesManagers.List.call()
    } catch (error) {
      this.phaseValue = FAILED
      this.statusValue = 'Your notices could not load'
      throw error
    }
    this.noticesValue = notices.map(notice => notice.toObject())
    this.phaseValue = LOADED
    this.statusValue = BaseNoticesSection.countLabelOf(notices.length, notices.length)
    this.#opened(this.itemValue)
  }

  /** @param {NoticeRecord} notice a new one, on top and unread, said once */
  #added (notice) {
    this.noticesValue = [notice, ...this.noticesValue.filter(({ id }) => id !== notice.id)]
    this.statusValue = `New notice: ${notice.title}`
  }

  /** @param {string[]} ids the ones now read */
  #markedRead (ids) {
    this.noticesValue = this.noticesValue.map(notice => (ids.includes(notice.id) ? { ...notice, read: true } : notice))
  }

  /** @param {string[]} ids the ones gone: their entries go, and their details close */
  #removed (ids) {
    this.noticesValue = this.noticesValue.filter(({ id }) => !ids.includes(id))
    if (ids.includes(this.itemValue)) this.itemValue = ''
  }

  noticesValueChanged () {
    this.#placeFocus()
  }

  itemValueChanged (id) {
    this.#opened(id)
    this.#placeFocus()
  }

  // --- The details --------------------------------------------------------

  /** An entry's title: shows its details, which marks it read (UC53). */
  showDetails (event) {
    const notice = this.#noticeOf(event)
    this.#focusAfterRender = this.constructor.surface === 'popup' ? `${this.element.id}-back` : `${this.element.id}-detail-title`
    // already open: nothing renders again, so focus moves now rather than on some later change
    if (notice.id === this.itemValue) this.#placeFocus()
    else this.itemValue = notice.id
  }

  /** Back or Close: the list again, focus on the entry, filters kept (UC51). */
  closeDetails () {
    this.#focusAfterRender = `${BaseNoticesSection.entryIdOf(this.element.id, this.itemValue)}-title`
    this.itemValue = ''
  }

  // --- The actions ----------------------------------------------------------

  /** An entry's "Mark as read". */
  markAsRead (event) {
    const notice = this.#noticeOf(event)
    if (!notice) return
    // the button goes with the unread state: focus stays on the entry
    this.#focusAfterRender = `${BaseNoticesSection.entryIdOf(this.element.id, notice.id)}-title`
    this.#run('marking a notice read', async () => this.#markedRead(await this.#written(NoticesManagers.MarkRead, [notice.id])))
  }

  /** "Mark all as read", with no confirmation (UC65): the button goes, so focus goes to the list. */
  markAllAsRead () {
    this.#run('marking every notice read', async () => {
      const done = await this.#written(NoticesManagers.MarkAllRead)
      this.#focusAfterRender = `${this.element.id}-list`
      this.#markedRead(done)
      this.#say(`Marked ${done.length} ${done.length === 1 ? 'notice' : 'notices'} as read.`)
    })
  }

  /** Remove, in an entry's menu or the details, with no confirmation (UC54). */
  remove (event) {
    const notice = this.#noticeOf(event)
    if (!notice) return
    this.#focusAfterRender = this.#focusAfterRemoving(notice.id)
    this.#run('removing a notice', async () => {
      const done = await this.#written(NoticesManagers.Delete, [notice.id])
      this.#removed(done)
      if (done.length > 0) this.#say('Notice removed.')
    })
  }

  /** More's "Remove all notices…": asks first (SH-4). */
  askToRemoveAll () {
    this.confirmingValue = true
  }

  /** The confirmation's "Remove all" (UC66). */
  removeAll () {
    this.#run('removing every notice', async () => {
      this.#removed(await this.#written(NoticesManagers.Clear))
      this.#say('Notices removed.')
    })
  }

  /** The confirmation closed, whatever the answer. */
  stopAsking () {
    this.confirmingValue = false
  }

  // --- The follow-ups -------------------------------------------------------

  /**
   * A notice's follow-up, in its entry, its menu or its details, as
   * NoticeFollowUp says: its section, asked of the layout (the section, not
   * the item: a notice doesn't keep what it is about yet), or the check of
   * the connection. Resume (UC35) is wired once Downloads.Resume, a page
   * manager, exists (#332).
   */
  follow (event) {
    const notice = this.#noticeOf(event)
    if (!notice) return
    const followUp = NoticeFollowUp.forNotice(notice)
    if (followUp.section) this.dispatch('switch-section', { detail: { section: followUp.section } })
    if (followUp.action === FollowUpAction.CHECK_CONNECTION) this.checkConnection()
  }

  /** A failed notice's "Try again" (UC18): wired once Downloads.Restart, a page manager, exists (#332). */
  tryAgain () {}

  /**
   * "Check the connection" (UC45): the cloud is checked from the page, the
   * button shows it is checking, then the Toast says what the check found.
   */
  checkConnection () {
    if (this.cloudStateValue === CHECKING) return
    const before = this.cloudStateValue
    this.cloudStateValue = CHECKING
    this.#run('checking the connection', async () => {
      try {
        this.cloudStateValue = await BaseNoticesSection.#connectivity()
      } catch (error) {
        // a bug, not the cloud: the button works again, and the error goes on to the handler
        this.cloudStateValue = before
        throw error
      }
      this.#say(CHECK_SENTENCES[this.cloudStateValue])
    })
  }

  /** @returns {Promise<string>} what the cloud's check found */
  static async #connectivity () {
    try {
      return await ConnectivityCheckManager.call()
    } catch (error) {
      // the cloud answered in a way YoLeo can't read (SH-8): to the user, it is still not reachable
      if (error instanceof BaseApi.CloudError) return NOT_CONNECTED
      throw error
    }
  }

  /** The layout's own `switchSection`: nothing to do before it. */
  switchSection () {}

  // --- Search and filters ---------------------------------------------------

  /** The search field changed: the entries follow as the user types (UC52). */
  searchChanged (event) {
    this.queryValue = event.target.value
    this.#sayCount()
  }

  /** A Filter menu item: "Unread only", a kind, or when. */
  filterChanged (event) {
    const { filter, kind, when } = event.currentTarget.dataset
    if (filter === 'unread') this.unreadOnlyValue = !this.unreadOnlyValue
    if (filter === 'kind') {
      this.kindsValue = this.kindsValue.includes(kind) ? this.kindsValue.filter(each => each !== kind) : [...this.kindsValue, kind]
    }
    if (filter === 'when') this.whenValue = when
    this.#sayCount()
  }

  /** A token's remove: that filter goes. */
  removeFilter (event) {
    const { filter, kind } = event.currentTarget.dataset
    if (filter === 'unread') this.unreadOnlyValue = false
    if (filter === 'kind') this.kindsValue = this.kindsValue.filter(each => each !== kind)
    if (filter === 'when') this.whenValue = ANY_TIME
    this.#sayCount()
  }

  /** The bar's "Clear filters": the search stays. */
  clearFilters () {
    this.unreadOnlyValue = false
    this.kindsValue = []
    this.whenValue = ANY_TIME
    this.#sayCount()
  }

  /** No results' "Clear search and filters". */
  clearSearchAndFilters () {
    this.queryValue = ''
    this.clearFilters()
  }

  /** The Toast left: its message is forgotten. */
  clearToast () {
    this.toastMessageValue = ''
    this.toastVariantValue = 'default'
  }

  // --- Helpers --------------------------------------------------------------

  /**
   * Runs a Notices manager's write. A notice it was given but did not return
   * is gone, removed by another page: its entry goes too, and a danger Toast
   * says it (SH-1); an error is said in the Toast and goes on to the handler.
   *
   * @param {{ call: (ids?: string[]) => Promise<import('../../models/notice.js').Notice[]> }} manager
   * @param {string[]} [ids] the notices to write; none when the manager works on every notice
   * @returns {Promise<string[]>} the ids it did
   */
  async #written (manager, ids) {
    let notices
    try {
      notices = await (ids ? manager.call(ids) : manager.call())
    } catch (error) {
      this.#fail(FAILED_SENTENCE)
      throw error
    }
    const done = notices.map(({ id }) => id)
    const gone = (ids ?? []).filter(id => !done.includes(id))
    if (gone.length > 0) {
      const focus = this.#focusAfterRender
      this.#fail(GONE_SENTENCE)
      // their entries go: focus goes where the action meant it to, or to the section's title, never to the page
      this.#focusAfterRender = focus ?? `${BaseNoticesSection.headerIdOf(this.element.id)}-title`
      this.#removed(gone)
    }
    return done
  }

  /**
   * Runs an action's work; an error nothing else handles goes to the
   * application's handler rather than becoming an unhandled rejection.
   *
   * @param {string} what what the work was doing, for the handler's log
   * @param {() => Promise<unknown>} work
   */
  #run (what, work) {
    work().catch(error => this.context.handleError(error, what))
  }

  /** @param {string} message why it could not be done, in the Toast */
  #fail (message) {
    this.#focusAfterRender = null
    this.toastVariantValue = 'danger'
    this.toastMessageValue = message
  }

  /** @param {string} message what was done, in the Toast */
  #say (message) {
    this.toastVariantValue = 'default'
    this.toastMessageValue = message
  }

  /** Says how many notices the search and the filters leave. */
  #sayCount () {
    const shown = this.#shown()
    this.statusValue = BaseNoticesSection.countLabelOf(shown.length, this.noticesValue.length)
  }

  /** @returns {NoticeRecord[]} the notices the search and the filters leave */
  #shown () {
    return BaseNoticesSection.shownOf({
      notices: this.noticesValue,
      query: this.queryValue,
      unreadOnly: this.unreadOnlyValue,
      kinds: this.kindsValue,
      when: this.whenValue
    })
  }

  /**
   * The open notice, if any: marked read while unread (UC53).
   *
   * @param {string} id
   */
  #opened (id) {
    const notice = this.noticesValue.find(each => each.id === id)
    if (!notice) return
    if (!notice.read) this.#run('marking a notice read', async () => this.#markedRead(await this.#written(NoticesManagers.MarkRead, [id])))
  }

  /**
   * @param {Event} event from an entry, its menu, or the details
   * @returns {NoticeRecord|undefined} its notice; none when a broadcast removed it since it rendered
   */
  #noticeOf (event) {
    const { noticeId } = event.currentTarget.closest('[data-notice-id]').dataset
    return this.noticesValue.find(({ id }) => id === noticeId)
  }

  /**
   * @param {string} id the notice being removed
   * @returns {string} where focus goes once its entry is gone: the next entry's title, the previous one's, or the list
   */
  #focusAfterRemoving (id) {
    const shown = this.#shown()
    const index = shown.findIndex(notice => notice.id === id)
    const next = shown[index + 1] ?? shown[index - 1]
    return next ? `${BaseNoticesSection.entryIdOf(this.element.id, next.id)}-title` : `${this.element.id}-list`
  }

  /**
   * Focuses what an action asked for, now that the view has rendered again:
   * an entry's title focuses its button. When it isn't there (a filter hides
   * the entry, or a Blankslate took the list's place), the section's title takes
   * focus, so it never drops to the page nor moves later on its own.
   */
  #placeFocus () {
    if (!this.#focusAfterRender) return
    const root = this.element.getRootNode()
    const element = root.getElementById(this.#focusAfterRender) ?? root.getElementById(`${BaseNoticesSection.headerIdOf(this.element.id)}-title`)
    this.#focusAfterRender = null
    ;(element?.closest('button') ?? element)?.focus()
  }
}
