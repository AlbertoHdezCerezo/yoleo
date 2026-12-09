import { contextOf } from '../../app/context/provided_context.js'
import { DownloadChanged } from '../../app/events/downloads/download_changed.js'
import { DownloadsRemoved } from '../../app/events/downloads/downloads_removed.js'
import { DownloadsUpdated } from '../../app/events/downloads/downloads_updated.js'
import * as Managers from '../../app/managers/index.js'
import { Attempt } from '../../app/models/attempt.js'
import { AttemptState, FINISHED_ATTEMPT_STATES } from '../../app/models/attempt_states.js'
import { Download } from '../../app/models/download.js'
import { EventFailed } from '../../lib/events/index.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Blankslate from '../common/blankslate_controller.js'
import ConfirmationDialog from '../common/confirmation_dialog_controller.js'
import { SizeFormat, TimeFormat } from '../common/formats.js'
import List from '../common/list_controller.js'
import ListCountBar from '../common/list_count_bar_controller.js'
import SearchFilterBar from '../common/search_filter_bar_controller.js'
import Toast from '../common/toast_controller.js'
import ListDetailLayout from '../layout/list_detail_layout_controller.js'
import Section from '../layout/section_controller.js'
import CurrentDownloadCard from './current_download_card_controller.js'
import DownloadDetail from './download_detail_controller.js'
import DownloadRow from './download_row.js'
import {
  DETAIL_WORDS, FAILURE_SENTENCES, partOf, PERIOD_WORDS, REASON_SENTENCES, STATE_FILTER_WORDS, STATE_WORDS, UNKNOWN_FAILURE_SENTENCE, UNKNOWN_REASON_SENTENCE
} from './download_words.js'

/** @typedef {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} RenderArguments */

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

const PENDING = 'pending'
const LOADED = 'loaded'
const LOAD_FAILED = 'failed'

const ANY_TIME = 'any'
const TODAY = 'today'
const LAST_7_DAYS = 'last7Days'
const LAST_30_DAYS = 'last30Days'
/** How many days back each When choice reaches, counting today as 0. */
const PERIOD_DAYS = Object.freeze({ [TODAY]: 1, [LAST_7_DAYS]: 7, [LAST_30_DAYS]: 30 })

/** The Filter menu's states (Dp06), each the download states it keeps. */
const STATE_FILTERS = Object.freeze({
  inProgress: [QUEUED, READING, SENDING, PAUSED, INTERRUPTED],
  onYourRemarkable: [ON_YOUR_REMARKABLE],
  failed: [FAILED],
  cancelled: [CANCELLED]
})

/** The states a row shows a bar in. */
const BAR_STATES = Object.freeze([READING, SENDING, PAUSED, INTERRUPTED])
/** The states the side panel pins, the first one found first (Ds01, Ds16). */
const PINNED_STATES = Object.freeze([SENDING, READING, INTERRUPTED, PAUSED])
const PINNED_EYEBROWS = Object.freeze({ [SENDING]: 'Now', [READING]: 'Now', [INTERRUPTED]: 'Interrupted', [PAUSED]: 'Paused' })
/** The states More's "Pause all" and "Resume all" act on. */
const PAUSABLE_STATES = Object.freeze([QUEUED, READING, SENDING])
const RESUMABLE_STATES = Object.freeze([PAUSED, INTERRUPTED])

/** More than this many interrupted downloads are resumed with "Resume all", not "Resume both". */
const BOTH = 2
/** A whole, in percent. */
const FULL = 100

const TIMES = new TimeFormat()
const SIZES = new SizeFormat()

/**
 * One thing the user can do to a download: its words, its icon and the
 * section's method it runs. The row shows some of them inline (DownloadRow
 * says which), its menu and the details the rest.
 */
class DownloadAction {
  /** @type {string} */
  #label
  /** @type {string} */
  #iconName
  /** @type {string} */
  #method

  /**
   * @param {object} action
   * @param {string} action.label its words
   * @param {string} action.iconName its icon, in the details
   * @param {string} action.method the DownloadsSection method it runs
   */
  constructor ({ label, iconName, method }) {
    this.#label = label
    this.#iconName = iconName
    this.#method = method
  }

  /** @returns {string} */
  get label () {
    return this.#label
  }

  /** @returns {string} */
  get iconName () {
    return this.#iconName
  }

  /** @returns {string} */
  get method () {
    return this.#method
  }
}

/** Every action, by DownloadRow's names for its inline ones. */
const ACTIONS = Object.freeze({
  pause: new DownloadAction({ label: 'Pause', iconName: 'pause', method: 'pause' }),
  resume: new DownloadAction({ label: 'Resume', iconName: 'play', method: 'resume' }),
  cancel: new DownloadAction({ label: 'Cancel', iconName: 'x', method: 'cancel' }),
  tryAgain: new DownloadAction({ label: 'Try again', iconName: 'retry', method: 'restart' }),
  sendAgain: new DownloadAction({ label: 'Send again', iconName: 'retry', method: 'restart' }),
  openInDocuments: new DownloadAction({ label: 'Open in Documents', iconName: 'file', method: 'openInDocuments' })
})

/**
 * The Downloads section: what YoLeo is sending to the reMarkable, and what it
 * sent, on the popup, the side panel and the Manager (UC12–UC22, UC35). It
 * finds its page's application context when it connects, lists the
 * downloads through `Downloads.List`, a page manager that returns the
 * models, reads their attempts, follows each change (`DownloadChanged`,
 * `DownloadsRemoved`) and runs the user's actions through the Downloads
 * managers. The list changes only when a broadcast says so, so every open
 * page stays in step.
 *
 * It keeps the downloads and their attempts as the models' `toObject()`s, in
 * values, and renders from the models it builds back from them: the rows
 * through DownloadRow, the details through `DownloadDetail.optionsFor`.
 *
 * It draws a `Layout.Section` (docs/design/pages.md, "The sections'
 * contract"): the header (More: Resume all, Pause all, Remove finished
 * downloads), the side panel's pinned download, the flush Banner (not
 * connected, or interrupted downloads with "Resume both"), then the
 * SearchFilterBar, the count and the list; and the open download's details:
 * the popup's drill-in, the side panel's "Selected" block or the Manager's
 * pane. The app layout gives the cloud's state and the download the page's
 * address opens (`currentItemId`), and follows `navigate` to another section.
 *
 * @example
 * // the app layout, for the downloads section (src/page/sections.js)
 * Downloads.DownloadsSection.render({
 *   surface: 'sidePanel',
 *   values: { cloudState: this.cloudState, currentItemId: this.currentItemId },
 *   actions: { navigate: this.boundMethodToChildComponent('navigate') }   // event.detail: { section, currentItemId }
 * })
 */
export default class DownloadsSection extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // fills the frame's main, a flex column, so its Section's content scrolls
    this.classes('tw:flex-1 tw:flex tw:flex-col tw:min-h-0')
    // the drill-in, pinned block or split, and DownloadDetail's own surface
    this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })

    // from the app layout
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    // the download open, from the page's address at first; then the section's own
    this.value('currentItemId', StimulusValueTypes.String, { default: '' })

    // the section's own state
    this.value('phase', StimulusValueTypes.String, { default: PENDING, in: [PENDING, LOADED, LOAD_FAILED] })
    // every Download's toObject(), newest first
    this.value('downloads', StimulusValueTypes.Array, { default: [] })
    // each download's Attempts' toObject()s, by the download's id
    this.value('attempts', StimulusValueTypes.Object, { default: {} })
    this.value('query', StimulusValueTypes.String, { default: '' })
    this.value('stateFilters', StimulusValueTypes.Array, { default: [] })
    this.value('period', StimulusValueTypes.String, { default: ANY_TIME, in: [ANY_TIME, TODAY, LAST_7_DAYS, LAST_30_DAYS] })
    // the open confirmation: removing one download, or the finished ones
    this.value('confirming', StimulusValueTypes.String, { default: '', in: ['', 'remove', 'clear'] })
    this.value('removingId', StimulusValueTypes.String, { default: '' })
    this.value('toastMessage', StimulusValueTypes.String, { default: '' })
    this.value('toastVariant', StimulusValueTypes.String, { default: 'default', in: ['default', 'danger'] })
    this.value('status', StimulusValueTypes.String, { default: '' })

    this.actions({ navigate: 'yo-downloads--downloads-section:navigate' })
  }

  /** @type {import('../../app/context/provided_context.js').ApplicationContext} the page's, found on connect */
  #applicationContext
  /** @type {Array<() => void>} */
  #unsubscribes = []
  /** @type {string|null} the element to focus once the section renders again */
  #focusAfterRender = null
  /** @type {string|null} the download the user asked to remove, until DownloadsRemoved says it went */
  #awaitingRemovalOf = null
  /** @type {string|null} where focus goes once it went */
  #focusAfterRemoval = null

  /**
   * Finds the context, follows the broadcasts and lists the downloads.
   * Loading never rejects: a failure shows the failed state.
   */
  connect () {
    this.#applicationContext = contextOf(this.element)
    this.#unsubscribes = [
      DownloadChanged.subscribe(this.#applicationContext, ({ download, attempt }) => this.#changed(download, attempt)),
      DownloadsRemoved.subscribe(this.#applicationContext, ({ ids }) => this.#removed(ids))
    ]
    this.load()
  }

  /** Stops following the broadcasts. */
  disconnect () {
    this.#unsubscribes.forEach(unsubscribe => unsubscribe())
    this.#unsubscribes = []
  }

  // --- The template -----------------------------------------------------

  /**
   * The section's header, pinned block, banner and content, in a
   * `Layout.Section`; the app layout draws the frame around it.
   *
   * @this {RenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const downloads = DownloadsSection.downloadsOf(this.downloads)
    const open = downloads.find(({ id }) => id === this.currentItemId)
    const overlays = DownloadsSection.overlaysFor(this, downloads)
    const drillIn = this.surface === 'popup' && open
    return Section.render({
      surface: this.surface,
      slots: {
        header: drillIn ? DownloadsSection.drillInHeaderFor(this) : DownloadsSection.headerFor(this, downloads),
        pinned: this.surface === 'sidePanel' ? DownloadsSection.pinnedFor(this, downloads, open) : null,
        banner: DownloadsSection.bannerFor(this, downloads),
        default: html`${DownloadsSection.contentFor(this, downloads, open)}${overlays}`
      }
    })
  }

  /**
   * Under the header: the Manager's split, with the open download or its
   * placeholder; the popup's drill-in while a download is open; else the list.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @param {Download|undefined} open
   * @returns {import('lit-html').TemplateResult}
   */
  static contentFor (view, downloads, open) {
    if (view.surface === 'manager') {
      return ListDetailLayout.render({
        slots: {
          list: DownloadsSection.listColumnFor(view, downloads),
          detail: open ? DownloadsSection.detailFor(view, open) : null,
          placeholder: {
            slots: {
              visual: { values: { name: 'list' } },
              heading: 'Select a download',
              description: 'Its details and log appear here.'
            }
          }
        }
      })
    }
    if (view.surface === 'popup' && open) {
      return html`<div id="${view.id}-drill-in" class="tw:px-8 tw:py-5">${DownloadsSection.detailFor(view, open)}</div>`
    }
    return DownloadsSection.listColumnFor(view, downloads)
  }

  /**
   * @param {object[]} downloads the `downloads` value
   * @returns {Download[]} the downloads, as models, newest first
   */
  static downloadsOf (downloads) {
    return downloads.map(download => Download.fromObject(download))
  }

  /**
   * @param {Record<string, object[]>} attempts the `attempts` value
   * @param {string} id a download's
   * @returns {Attempt[]} its attempts, as models, by number
   */
  static attemptsOf (attempts, id) {
    return (attempts[id] ?? []).map(attempt => Attempt.fromObject(attempt)).toSorted((one, other) => one.number - other.number)
  }

  /**
   * The downloads the search and the filters leave, newest first (UC13).
   *
   * @param {Download[]} downloads
   * @param {object} filters
   * @param {string} filters.query
   * @param {string[]} filters.stateFilters
   * @param {string} filters.period
   * @returns {Download[]}
   */
  static shownOf (downloads, { query, stateFilters, period }) {
    const words = query.trim().toLocaleLowerCase()
    const states = stateFilters.flatMap(filter => STATE_FILTERS[filter])
    return downloads.filter(download =>
      (words === '' || `${download.name}\n${download.link}`.toLocaleLowerCase().includes(words)) &&
      (states.length === 0 || states.includes(download.state)) &&
      (period === ANY_TIME || TIMES.daysAgo(download.requestedAt) < PERIOD_DAYS[period]))
  }

  /**
   * @param {number} shown
   * @param {number} total
   * @returns {string} "8 downloads", or "1 of 8 downloads" while a search or filter leaves out some
   */
  static countLabelOf (shown, total) {
    const downloads = total === 1 ? 'download' : 'downloads'
    return shown === total ? `${total} ${downloads}` : `${shown} of ${total} ${downloads}`
  }

  /**
   * "Downloads", and More (Dp05): Resume all, Pause all, Remove finished
   * downloads; an item with nothing to act on is inactive.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @returns {object} SectionHeader options
   */
  static headerFor (view, downloads) {
    const item = (label, method, { any, none, danger = false }) => ({
      ...(danger && { variant: 'danger' }),
      ...(any ? { actions: { select: view.boundMethodToChildComponent(method) } } : { inactive: true }),
      slots: { default: label, ...(!any && { description: none }) }
    })
    const some = states => downloads.some(({ state }) => states.includes(state))
    return {
      id: DownloadsSection.headerIdOf(view.id),
      values: { menuLabel: 'More' },
      slots: {
        title: 'Downloads',
        menu: {
          slots: {
            groups: [
              {
                slots: {
                  items: [
                    item('Resume all', 'resumeAll', { any: some(RESUMABLE_STATES), none: 'Nothing is paused or interrupted.' }),
                    item('Pause all', 'pauseAll', { any: some(PAUSABLE_STATES), none: 'Nothing is under way.' })
                  ]
                }
              },
              {
                slots: {
                  items: [
                    item('Remove finished downloads…', 'askToClear', { any: some(FINISHED_ATTEMPT_STATES), none: 'Nothing has finished.', danger: true })
                  ]
                }
              }
            ]
          }
        }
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
   * The popup's drill-in header: "Details and log", with Back to the list (Dp19).
   *
   * @param {RenderArguments} view
   * @returns {object} SectionHeader options
   */
  static drillInHeaderFor (view) {
    return {
      id: DownloadsSection.headerIdOf(view.id),
      slots: {
        title: 'Details and log',
        back: { id: `${view.id}-back`, values: { label: 'Back to downloads' }, actions: { press: view.boundMethodToChildComponent('closeDetails') } }
      }
    }
  }

  /**
   * One flush Banner at a time: not connected (decision 7), or else the
   * downloads the browser's closing interrupted, with "Resume both" (Dp16).
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @returns {object|null} Banner options
   */
  static bannerFor (view, downloads) {
    if (view.cloudState === 'notConnected') return { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } }
    const interrupted = downloads.filter(({ state }) => state === INTERRUPTED).length
    if (interrupted === 0) return null
    const resume = interrupted === 1 ? 'Resume' : interrupted === BOTH ? 'Resume both' : 'Resume all'
    return {
      variant: 'attention',
      slots: {
        heading: interrupted === 1
          ? '1 download was interrupted when the browser closed'
          : `${interrupted} downloads were interrupted when the browser closed`,
        primaryAction: { slots: { default: resume }, actions: { press: view.boundMethodToChildComponent('resumeInterrupted') } }
      }
    }
  }

  /**
   * The side panel's pinned block: the open download, "Selected", with
   * Close (Ds03); with none open, the one under way (Ds01, Ds16); with
   * neither, none.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @param {Download|undefined} open
   * @returns {object|null} SidePanelPinnedArea options
   */
  static pinnedFor (view, downloads, open) {
    if (open) {
      return {
        slots: {
          eyebrow: 'Selected',
          close: { values: { label: 'Close details' }, actions: { press: view.boundMethodToChildComponent('closeDetails') } },
          default: DownloadsSection.detailFor(view, open)
        }
      }
    }
    const current = PINNED_STATES.map(state => downloads.find(download => download.state === state)).find(Boolean)
    if (!current) return null
    const latest = DownloadsSection.attemptsOf(view.attempts, current.id).at(-1)
    const percent = DownloadsSection.percentOf(latest)
    return {
      slots: {
        eyebrow: PINNED_EYEBROWS[current.state],
        default: CurrentDownloadCard.render({
          values: { state: current.state, format: latest?.format?.toUpperCase() ?? '', progressText: `${percent}%` },
          slots: {
            title: current.name,
            link: DownloadsSection.shortLinkOf(current.link),
            state: STATE_WORDS[current.state],
            stateFacts: DownloadsSection.amountOf(latest) ?? `${percent}%`,
            progress: { values: { value: percent, label: current.name } }
          }
        })
      }
    }
  }

  /**
   * The list's column: the SearchFilterBar, then, by phase, the list with
   * its count, or the state that takes its place.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @returns {import('lit-html').TemplateResult}
   */
  static listColumnFor (view, downloads) {
    if (view.phase === LOAD_FAILED) {
      return DownloadsSection.blankslateFor({
        variant: 'danger',
        slots: {
          visual: { values: { name: 'cloud-off' } },
          heading: 'Your downloads could not load',
          primaryAction: { slots: { default: 'Try again' }, actions: { press: view.boundMethodToChildComponent('load') } }
        }
      })
    }
    if (view.phase === LOADED && downloads.length === 0) {
      return DownloadsSection.blankslateFor({
        slots: {
          visual: { values: { name: 'list' } },
          heading: 'No downloads yet',
          description: 'Documents you send to your reMarkable show up here, with their progress.',
          primaryAction: { slots: { default: 'New download' }, actions: { press: view.boundMethodToChildComponent('newDownload') } }
        }
      })
    }

    const shown = DownloadsSection.shownOf(downloads, view)
    const list = view.phase === LOADED && shown.length === 0
      ? DownloadsSection.blankslateFor({
        slots: {
          visual: { values: { name: 'search' } },
          heading: 'No downloads match',
          primaryAction: { slots: { default: 'Clear search and filters' }, actions: { press: view.boundMethodToChildComponent('clearSearchAndFilters') } }
        }
      })
      : html`
        ${view.phase === LOADED ? ListCountBar.render({ values: { countLabel: DownloadsSection.countLabelOf(shown.length, downloads.length) } }) : nothing}
        ${List.render({
          id: `${view.id}-list`,
          attributes: { tabindex: '-1' },
          aria: { label: 'Downloads' },
          values: { busy: view.phase === PENDING },
          slots: { items: shown.map(download => DownloadsSection.rowFor(view, download)) }
        })}`
    return html`${DownloadsSection.searchFilterBarFor(view, downloads)}${list}`
  }

  /**
   * @param {object} options Blankslate options
   * @returns {import('lit-html').TemplateResult} the Blankslate, centred in the list's area
   */
  static blankslateFor (options) {
    return html`<div class="tw:flex tw:min-h-full tw:flex-col tw:justify-center tw:px-8 tw:py-10">${Blankslate.render(options)}</div>`
  }

  /**
   * The search field and the Filter menu (Dp06): the states with their
   * counts and when, and a token for each filter on.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @returns {import('lit-html').TemplateResult}
   */
  static searchFilterBarFor (view, downloads) {
    const select = view.boundMethodToChildComponent('filterChanged')
    const countOf = filter => downloads.filter(({ state }) => STATE_FILTERS[filter].includes(state)).length
    const groups = [
      {
        values: { selectionVariant: 'multiple' },
        slots: {
          title: 'State',
          items: Object.keys(STATE_FILTERS).map(filter => ({
            values: { selected: view.stateFilters.includes(filter) },
            data: { filter: 'state', state: filter },
            slots: { default: STATE_FILTER_WORDS[filter], trailingText: String(countOf(filter)) },
            actions: { select }
          }))
        }
      },
      {
        values: { selectionVariant: 'single' },
        slots: {
          title: 'When',
          items: [ANY_TIME, TODAY, LAST_7_DAYS, LAST_30_DAYS].map(period => ({
            values: { selected: view.period === period },
            data: { filter: 'period', period },
            slots: { default: PERIOD_WORDS[period] },
            actions: { select }
          }))
        }
      }
    ]
    return SearchFilterBar.render({
      values: { searchLabel: 'Search downloads', query: view.query, filterLabel: 'Filter', clearLabel: 'Clear filters' },
      slots: { menu: { slots: { groups } }, tokens: DownloadsSection.tokensFor(view) },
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
      ...view.stateFilters.map(filter => token(STATE_FILTER_WORDS[filter], { filter: 'state', state: filter })),
      ...(view.period !== ANY_TIME ? [token(PERIOD_WORDS[view.period], { filter: 'period' })] : [])
    ]
  }

  /**
   * One download's row (Dp01): its state's inline actions, and its menu
   * (Dp04): those again, "Details and log", "Open the link", "Send again"
   * where it is not inline, and "Remove from the list" once it finished.
   *
   * @param {RenderArguments} view
   * @param {Download} download
   * @returns {object} ListItem options
   */
  static rowFor (view, download) {
    const latest = DownloadsSection.attemptsOf(view.attempts, download.id).at(-1)
    const row = DownloadRow.forDownload(download.state)
    const bound = action => view.boundMethodToChildComponent(action.method)
    const menuItem = (label, method, variant) => ({ ...(variant && { variant }), slots: { default: label }, actions: { select: view.boundMethodToChildComponent(method) } })
    const percent = DownloadsSection.percentOf(latest)
    const sendsAgain = DownloadsSection.sendsAgain(latest) && !row.inlineActions.some(name => ACTIONS[name].method === 'restart')
    const options = row.itemWith({
      id: DownloadsSection.rowIdOf(view.id, download.id),
      title: download.name,
      link: DownloadsSection.shortLinkOf(download.link),
      word: STATE_WORDS[download.state],
      facts: DownloadsSection.factsOf(download, latest),
      ...(BAR_STATES.includes(download.state) && { progress: percent, progressText: `${percent}%` }),
      ...(download.state === FAILED && { reason: FAILURE_SENTENCES[latest?.failure?.reason] ?? UNKNOWN_FAILURE_SENTENCE }),
      selectLabel: `Select ${download.name}`,
      current: view.surface === 'manager' && download.id === view.currentItemId,
      actions: Object.fromEntries(row.inlineActions.map(name => [name, { label: ACTIONS[name].label, press: bound(ACTIONS[name]) }])),
      menu: {
        label: 'More actions',
        groups: [
          ...(row.inlineActions.length > 0
            ? [{ slots: { items: row.inlineActions.map(name => menuItem(ACTIONS[name].label, ACTIONS[name].method)) } }]
            : []),
          {
            slots: {
              items: [
                menuItem('Details and log', 'showDetails'),
                menuItem('Open the link', 'openTheLink'),
                ...(sendsAgain ? [menuItem(ACTIONS.sendAgain.label, ACTIONS.sendAgain.method)] : [])
              ]
            }
          },
          ...(FINISHED_ATTEMPT_STATES.includes(download.state)
            ? [{ slots: { items: [menuItem('Remove from the list…', 'askToRemove', 'danger')] } }]
            : [])
        ]
      },
      open: view.boundMethodToChildComponent('showDetails')
    })
    return { ...options, data: { downloadId: download.id } }
  }

  /**
   * @param {Download} download
   * @param {Attempt|undefined} latest its latest attempt
   * @returns {string} its format, size, folder and, once it ended, when (Dp01): "PDF · 1.3 MB · /YoLeo · Today, 10:42"
   */
  static factsOf (download, latest) {
    const size = BAR_STATES.includes(download.state)
      ? DownloadsSection.amountOf(latest)
      : download.state !== FAILED && latest?.sizeBytes ? SIZES.format(latest.sizeBytes) : null
    return [
      latest?.format?.toUpperCase(),
      size,
      latest?.folderPath ?? download.folderPath,
      latest?.finished && latest.finishedAt ? TIMES.format(latest.finishedAt) : null
    ].filter(Boolean).join(' · ')
  }

  /**
   * @param {Attempt|undefined} attempt one under way
   * @returns {string|null} how much of the document it has got, "3.1 of 4.8 MB"; null while its size is unknown or nothing
   */
  static amountOf (attempt) {
    if (attempt?.progress?.total > 0) return partOf(attempt.progress.done, attempt.progress.total)
    if (!attempt?.sizeBytes) return null
    return partOf(Math.round(attempt.sizeBytes * DownloadsSection.percentOf(attempt) / FULL), attempt.sizeBytes)
  }

  /**
   * @param {Attempt|undefined} attempt
   * @returns {number} how far it has got, 0 to 100: its bytes, or else its open step's percent
   */
  static percentOf (attempt) {
    if (attempt?.progress?.total > 0) return Math.round(attempt.progress.done * FULL / attempt.progress.total)
    return attempt?.steps.at(-1)?.percent ?? 0
  }

  /**
   * @param {Attempt|undefined} latest a download's latest attempt
   * @returns {boolean} whether it may be sent again (UC18, UC19): cancelled, interrupted, failed for a reason that
   *   may pass, or on the reMarkable
   */
  static sendsAgain (latest) {
    return Boolean(latest) && (latest.retryable || latest.state === ON_YOUR_REMARKABLE)
  }

  /**
   * @param {string} link
   * @returns {string} the link without its scheme, as the rows show it
   */
  static shortLinkOf (link) {
    return link.replace(/^https?:\/\//, '')
  }

  /**
   * @param {string} viewId
   * @param {string} downloadId
   * @returns {string} the id of the download's row; its title is `<row id>-title`
   */
  static rowIdOf (viewId, downloadId) {
    return `${viewId}-download-${downloadId}`
  }

  /**
   * The open download in full (Dp19, Dp20, Ds03, Dm01): its state's
   * actions, "Send again" where it may, "Open the link", a real link, and
   * Remove once it finished; then its details and attempts.
   *
   * @param {RenderArguments} view
   * @param {Download} download
   * @returns {import('lit-html').TemplateResult}
   */
  static detailFor (view, download) {
    const attempts = DownloadsSection.attemptsOf(view.attempts, download.id)
    const latest = attempts.at(-1)
    const inline = DownloadRow.forDownload(download.state).inlineActions.map(name => ACTIONS[name])
    const actions = DownloadsSection.sendsAgain(latest) && !inline.some(({ method }) => method === 'restart') ? [...inline, ACTIONS.sendAgain] : inline
    const button = (label, iconName, options) => ({ ...options, slots: { default: label, leadingVisual: { values: { name: iconName } } } })
    const buttons = [
      ...actions.map((action, index) => button(action.label, action.iconName, {
        ...(index === 0 && { variant: 'primary' }),
        actions: { press: view.boundMethodToChildComponent(action.method) }
      })),
      button('Open the link', 'external', { tag: 'a', attributes: { href: download.link, target: '_blank', rel: 'noopener' } }),
      ...(FINISHED_ATTEMPT_STATES.includes(download.state)
        ? [button('Remove', 'trash', { variant: 'invisible', actions: { press: view.boundMethodToChildComponent('askToRemove') } })]
        : [])
    ]
    const options = DownloadDetail.optionsFor(download, attempts, { id: `${view.id}-detail`, surface: view.surface, words: DETAIL_WORDS, buttons })
    return DownloadDetail.render({ ...options, data: { downloadId: download.id } })
  }

  /**
   * What sits over the content on every surface: the Toast, the
   * confirmation to remove, and the status region for what the user did not
   * do directly.
   *
   * @param {RenderArguments} view
   * @param {Download[]} downloads
   * @returns {import('lit-html').TemplateResult}
   */
  static overlaysFor (view, downloads) {
    const removing = downloads.find(({ id }) => id === view.removingId)
    const words = view.confirming === 'clear'
      ? {
          heading: 'Remove finished downloads?',
          subtitle: 'Downloads on your reMarkable, failed, cancelled or interrupted leave the list. The documents stay on your reMarkable; queued, paused and running downloads stay.',
          cancelButton: 'Keep them',
          confirmButton: 'Remove'
        }
      : {
          heading: `Remove “${removing?.name ?? ''}” from the list?`,
          subtitle: 'The document stays on your reMarkable; only YoLeo’s record of this download goes.',
          cancelButton: 'Keep it',
          confirmButton: 'Remove'
        }
    return html`
      ${Toast.render({
        variant: view.toastVariant,
        values: { message: view.toastMessage, dismissLabel: 'Dismiss' },
        actions: { hide: view.boundMethodToChildComponent('clearToast') }
      })}
      ${ConfirmationDialog.render({
        values: { open: view.confirming !== '' },
        slots: words,
        actions: { confirm: view.boundMethodToChildComponent('confirm'), close: view.boundMethodToChildComponent('stopAsking') }
      })}
      ${view.htmlTag('span', { attributes: { role: 'status' }, classes: 'tw:sr-only' }).render(view.status)}`
  }

  // --- Loading and following ---------------------------------------------

  /** Lists the downloads, on connect and from the failed state's "Try again". */
  load () {
    this.#run('listing the downloads', () => this.#list())
  }

  /** The busy list, then the rows, or the failed state. */
  async #list () {
    this.phaseValue = PENDING
    this.statusValue = 'Loading downloads'
    let downloads
    let attempts
    try {
      downloads = await Managers.Downloads.List.call()
      // every attempt in one read, rather than one read per download
      attempts = await Attempt.search()
    } catch (error) {
      // the vault could not be read: the user sees the failed state and its Try again; the handler logs why
      this.phaseValue = LOAD_FAILED
      this.statusValue = 'Your downloads could not load'
      this.context.handleError(error, 'listing the downloads')
      return
    }
    const byDownload = Object.groupBy(attempts, ({ downloadId }) => downloadId)
    this.attemptsValue = Object.fromEntries(downloads.map(({ id }) => [id, (byDownload[id] ?? []).map(attempt => attempt.toObject())]))
    this.downloadsValue = downloads.map(download => download.toObject())
    this.phaseValue = LOADED
    this.statusValue = DownloadsSection.countLabelOf(downloads.length, downloads.length)
  }

  /**
   * @param {object} download a Download's `toObject()`, new or changed
   * @param {object|null} attempt its latest Attempt's, if it has one
   */
  #changed (download, attempt) {
    const others = this.downloadsValue.filter(({ id }) => id !== download.id)
    const index = this.downloadsValue.findIndex(({ id }) => id === download.id)
    const at = index === -1 ? others.findIndex(({ requestedAt }) => requestedAt < download.requestedAt) : index
    if (attempt) {
      const kept = (this.attemptsValue[download.id] ?? []).filter(({ id }) => id !== attempt.id)
      this.attemptsValue = { ...this.attemptsValue, [download.id]: [...kept, attempt] }
    }
    this.downloadsValue = at === -1 ? [...others, download] : others.toSpliced(at, 0, download)
  }

  /**
   * @param {string[]} ids the ones gone: their rows go, their details and a
   *   confirmation to remove one of them close, and focus moves on from the
   *   one the user removed
   */
  #removed (ids) {
    if (ids.includes(this.#awaitingRemovalOf)) {
      this.#focusAfterRender = this.#focusAfterRemoval
      this.#awaitingRemovalOf = null
    }
    if (ids.includes(this.removingIdValue)) this.stopAsking()
    this.attemptsValue = Object.fromEntries(Object.entries(this.attemptsValue).filter(([id]) => !ids.includes(id)))
    this.downloadsValue = this.downloadsValue.filter(({ id }) => !ids.includes(id))
    if (ids.includes(this.currentItemIdValue)) this.currentItemIdValue = ''
  }

  downloadsValueChanged () {
    this.#placeFocus()
  }

  currentItemIdValueChanged () {
    // the popup's drill-in takes the list's place in PanelFrame's scrolling content, which keeps the list's scroll:
    // it starts from the top, with the banner
    if (this.surfaceValue === 'popup' && this.currentItemIdValue !== '') {
      this.element.getRootNode().getElementById(`${this.element.id}-drill-in`)?.parentElement.scrollTo({ top: 0 })
    }
    this.#placeFocus()
  }

  // --- The details --------------------------------------------------------

  /** A row's title, or its menu's "Details and log": shows its details. */
  showDetails (event) {
    const download = this.#downloadOf(event)
    if (!download) return
    this.#focusAfterRender = this.surfaceValue === 'popup' ? `${this.element.id}-back` : `${this.element.id}-detail-title`
    // already open: nothing renders again, so focus moves now rather than on some later change
    if (download.id === this.currentItemIdValue) this.#placeFocus()
    else this.currentItemIdValue = download.id
  }

  /** Back or Close: the list again, focus on the row, filters kept (UC12). */
  closeDetails () {
    this.#focusAfterRender = `${DownloadsSection.rowIdOf(this.element.id, this.currentItemIdValue)}-title`
    this.currentItemIdValue = ''
  }

  // --- The actions ----------------------------------------------------------

  /** Pause, on a row or the details (UC9). */
  pause (event) {
    this.#act(event, Managers.Downloads.Pause, 'pausing a download', 'Paused.')
  }

  /** Resume, on a row or the details (UC10). */
  resume (event) {
    this.#act(event, Managers.Downloads.Resume, 'resuming a download', 'Resumed.')
  }

  /** Cancel, on a row or the details, with no confirmation (UC11). */
  cancel (event) {
    this.#act(event, Managers.Downloads.Cancel, 'cancelling a download', 'Cancelled.')
  }

  /** "Try again" or "Send again": a new attempt (UC18). */
  restart (event) {
    const download = this.#downloadOf(event)
    if (download) this.#act(event, Managers.Downloads.Restart, 'restarting a download', download.state === FAILED ? 'Trying again.' : 'Sending again.')
  }

  /** "Open in Documents": the Documents section, at the document (DL-13). */
  openInDocuments (event) {
    const download = this.#downloadOf(event)
    if (!download) return
    const latest = DownloadsSection.attemptsOf(this.attemptsValue, download.id).at(-1)
    this.dispatch('navigate', { detail: { section: 'documents', currentItemId: latest.documentId } })
  }

  /** A row menu's "Open the link", in a new tab (UC17). */
  openTheLink (event) {
    const download = this.#downloadOf(event)
    if (download) window.open(download.link, '_blank', 'noopener')
  }

  /** The empty list's "New download": the New download section. */
  newDownload () {
    this.dispatch('navigate', { detail: { section: 'new-download' } })
  }

  /** "Remove from the list…", on a row's menu or the details: asks first (UC20, SH-4). */
  askToRemove (event) {
    const download = this.#downloadOf(event)
    if (!download) return
    this.removingIdValue = download.id
    this.confirmingValue = 'remove'
  }

  /** More's "Remove finished downloads…": asks first (UC22, SH-4). */
  askToClear () {
    this.confirmingValue = 'clear'
  }

  /** The confirmation's "Remove": the download asked about, or every finished one. */
  confirm () {
    if (this.confirmingValue === 'clear') {
      this.#run('removing the finished downloads', async () => {
        const reply = await this.#trigger(Managers.Downloads.Clear, {})
        if (reply) this.#say(reply.succeeded.length === 1 ? 'Removed 1 download from the list.' : `Removed ${reply.succeeded.length} downloads from the list.`)
      })
      return
    }
    const id = this.removingIdValue
    if (!this.downloadsValue.some(download => download.id === id)) return
    // other changes may render first; focus moves once the row is gone
    this.#awaitingRemovalOf = id
    this.#focusAfterRemoval = this.#focusAfterRemoving(id)
    this.#run('removing a download', async () => {
      const reply = await this.#trigger(Managers.Downloads.Remove, { ids: [id] })
      if (reply) this.#say('Removed from the list.')
    })
  }

  /** The confirmation closed, whatever the answer. */
  stopAsking () {
    this.confirmingValue = ''
    this.removingIdValue = ''
  }

  /** More's "Resume all": every paused or interrupted download goes on. */
  resumeAll () {
    this.#actOnEvery(RESUMABLE_STATES, Managers.Downloads.Resume, 'resuming every download', 'Resumed.')
  }

  /** More's "Pause all": every download under way pauses. */
  pauseAll () {
    this.#actOnEvery(PAUSABLE_STATES, Managers.Downloads.Pause, 'pausing every download', 'Paused.')
  }

  /** The Banner's "Resume both", "Resume all": the interrupted downloads go on (UC35). */
  resumeInterrupted () {
    this.#actOnEvery([INTERRUPTED], Managers.Downloads.Resume, 'resuming the interrupted downloads', 'Resumed.')
  }

  /** The app layout's own `navigate`: nothing to do before it. */
  navigate () {}

  // --- Search and filters ---------------------------------------------------

  /** The search field changed: the rows follow as the user types (UC13). */
  searchChanged (event) {
    this.queryValue = event.target.value
    this.#sayCount()
  }

  /** A Filter menu item: a state, or when. */
  filterChanged (event) {
    const { filter, state, period } = event.currentTarget.dataset
    if (filter === 'state') {
      this.stateFiltersValue = this.stateFiltersValue.includes(state)
        ? this.stateFiltersValue.filter(each => each !== state)
        : [...this.stateFiltersValue, state]
    }
    if (filter === 'period') this.periodValue = period
    this.#sayCount()
  }

  /** A token's remove: that filter goes. */
  removeFilter (event) {
    const { filter, state } = event.currentTarget.dataset
    if (filter === 'state') this.stateFiltersValue = this.stateFiltersValue.filter(each => each !== state)
    if (filter === 'period') this.periodValue = ANY_TIME
    this.#sayCount()
  }

  /** The bar's "Clear filters": the search stays. */
  clearFilters () {
    this.stateFiltersValue = []
    this.periodValue = ANY_TIME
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
   * Triggers a manager for the download an event came from.
   *
   * @param {Event} event from a row, its menu, or the details
   * @param {typeof import('../../lib/managers/index.js').BaseManager} manager
   * @param {string} what what it does, for the handler's log
   * @param {string} done what the Toast says once done
   */
  #act (event, manager, what, done) {
    const download = this.#downloadOf(event)
    if (!download) return
    this.#run(what, async () => {
      if (await this.#trigger(manager, { ids: [download.id] })) this.#say(done)
    })
  }

  /**
   * Triggers a manager for every download in those states, if any.
   *
   * @param {string[]} states
   * @param {typeof import('../../lib/managers/index.js').BaseManager} manager
   * @param {string} what what it does, for the handler's log
   * @param {string} done what the Toast says once done
   */
  #actOnEvery (states, manager, what, done) {
    const ids = this.downloadsValue.filter(({ state }) => states.includes(state)).map(({ id }) => id)
    if (ids.length === 0) return
    this.#run(what, async () => {
      if (await this.#trigger(manager, { ids })) this.#say(done)
    })
  }

  /**
   * Triggers a manager; a failure is said in a danger Toast, with its reason (SH-1).
   *
   * @param {typeof import('../../lib/managers/index.js').BaseManager} manager
   * @param {object} fields
   * @returns {Promise<DownloadsUpdated|null>} the reply, or null when it failed
   */
  async #trigger (manager, fields) {
    const reply = await manager.trigger(this.#applicationContext, fields)
    if (!(reply instanceof DownloadsUpdated)) {
      this.#fail(reply instanceof EventFailed ? reply.reason : null)
      return null
    }
    if (reply.failed.length > 0) {
      this.#fail(reply.failed[0].reason)
      return null
    }
    return reply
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

  /** @param {string|null} reason */
  #fail (reason) {
    this.#focusAfterRender = null
    this.#awaitingRemovalOf = null
    this.toastVariantValue = 'danger'
    this.toastMessageValue = REASON_SENTENCES[reason] ?? UNKNOWN_REASON_SENTENCE
  }

  /** @param {string} message what was done, in the Toast */
  #say (message) {
    this.toastVariantValue = 'default'
    this.toastMessageValue = message
  }

  /** Says how many downloads the search and the filters leave. */
  #sayCount () {
    this.statusValue = DownloadsSection.countLabelOf(this.#shown().length, this.downloadsValue.length)
  }

  /** @returns {Download[]} the downloads the search and the filters leave */
  #shown () {
    return DownloadsSection.shownOf(DownloadsSection.downloadsOf(this.downloadsValue), {
      query: this.queryValue,
      stateFilters: this.stateFiltersValue,
      period: this.periodValue
    })
  }

  /**
   * @param {Event} event from a row, its menu, or the details
   * @returns {Download|undefined} its download; none when a broadcast removed it since it rendered
   */
  #downloadOf (event) {
    const { downloadId } = event.currentTarget.closest('[data-download-id]').dataset
    return DownloadsSection.downloadsOf(this.downloadsValue).find(({ id }) => id === downloadId)
  }

  /**
   * @param {string} id the download being removed
   * @returns {string} where focus goes once its row is gone: the next row's title, the previous one's, or the list
   */
  #focusAfterRemoving (id) {
    const shown = this.#shown()
    const index = shown.findIndex(download => download.id === id)
    const next = shown[index + 1] ?? shown[index - 1]
    return next ? `${DownloadsSection.rowIdOf(this.element.id, next.id)}-title` : `${this.element.id}-list`
  }

  /**
   * Focuses what an action asked for, now that the section has rendered again:
   * a row's title focuses its button. When it isn't there (a filter hides
   * the row, or a Blankslate took the list's place), the section's title takes
   * focus, so it never drops to the page nor moves later on its own.
   */
  #placeFocus () {
    if (!this.#focusAfterRender) return
    const root = this.element.getRootNode()
    const element = root.getElementById(this.#focusAfterRender) ?? root.getElementById(`${DownloadsSection.headerIdOf(this.element.id)}-title`)
    this.#focusAfterRender = null
    ;(element?.closest('button') ?? element)?.focus()
  }
}
