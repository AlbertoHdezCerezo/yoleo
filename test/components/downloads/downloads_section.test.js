/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { deserialize, serialize } from 'node:v8'
import { Application } from '@hotwired/stimulus'
import { IDBFactory } from 'fake-indexeddb'
import { render } from 'lit-html'
import DownloadsSection from '../../../src/components/downloads/downloads_section_controller.js'
import { FAILURE_SENTENCES } from '../../../src/components/downloads/download_words.js'
import { DownloadsAnswers } from '../../../src/app/context/mock/downloads_answers.js'
import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../../src/app/context/mock/mock_vault.js'
import { provideContext } from '../../../src/app/context/provided_context.js'
import { CancelDownloads } from '../../../src/app/events/downloads/cancel_downloads.js'
import { ClearHistory } from '../../../src/app/events/downloads/clear_history.js'
import { DownloadChanged } from '../../../src/app/events/downloads/download_changed.js'
import { DownloadsRemoved } from '../../../src/app/events/downloads/downloads_removed.js'
import { DownloadsUpdated } from '../../../src/app/events/downloads/downloads_updated.js'
import { PauseDownloads } from '../../../src/app/events/downloads/pause_downloads.js'
import { RemoveDownloads } from '../../../src/app/events/downloads/remove_downloads.js'
import { RestartDownloads } from '../../../src/app/events/downloads/restart_downloads.js'
import { ResumeDownloads } from '../../../src/app/events/downloads/resume_downloads.js'
import { ConnectivityCheckManager } from '../../../src/app/managers/cloud/connectivity_check_manager.js'
import { ListManager } from '../../../src/app/managers/downloads/list_manager.js'
import AppLayout from '../../../src/components/layout/app_layout_controller.js'
import { BaseModel } from '../../../src/lib/model/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { stubDialogMethods } from '../../support/dialog.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

// jsdom has no structuredClone, which the mock context copies events with, as they cross to the page
globalThis.structuredClone ??= value => deserialize(serialize(value))

beforeAll(() => {
  stubDialogMethods()
  window.ResizeObserver = FakeResizeObserver
  // jsdom lays nothing out, so elements can't scroll
  window.Element.prototype.scrollTo = () => {}
})
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)

const DOWNLOADS_VALUE = 'data-yo-downloads--downloads-section-downloads-value'
const ATTEMPTS_VALUE = 'data-yo-downloads--downloads-section-attempts-value'

// The sample's downloads, one in each state, newest first.
const STATES = ['reading', 'sending', 'queued', 'paused', 'cancelled', 'interrupted', 'failed', 'onYourRemarkable']

// Replies come at once; broadcasts go out after them, one timer of 0 after another: more ticks than any action sends.
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const settle = () => Array.from({ length: 20 }).reduce(previous => previous.then(tick), Promise.resolve())

/** @type {Array<{ application: Application, container: HTMLElement, context: MockApplicationContext }>} */
const mounted = []

/**
 * Mounts the section under an element its context is provided to, as a page does, on a vault seeded with the sample.
 *
 * @param {object} [options]
 * @param {string} [options.surface]
 * @param {(ids: Record<string, string>) => object} [options.values] the section's values, from the sample's ids by state
 * @param {(fixtures: MockFixtures) => void} [options.seed] changes the sample before the vault saves it
 * @param {boolean} [options.answering] whether DownloadsAnswers answers the triggers
 * @param {(context: MockApplicationContext) => void} [options.setUp] more answers, after DownloadsAnswers'
 * @param {boolean} [options.inTheApp] in the app layout, as the downloads section, rather than alone
 * @returns {Promise<{ element: HTMLElement, section: DownloadsSection, context: MockApplicationContext, ids: Record<string, string>, sent: () => object[] }>}
 */
const mountSection = async ({ surface = 'popup', values = () => ({}), seed = () => {}, answering = true, setUp = () => {}, inTheApp = false } = {}) => {
  const fixtures = MockFixtures.sample()
  seed(fixtures)
  await MockVault.open({ fixtures, indexedDB: new IDBFactory() })
  const ids = Object.fromEntries(fixtures.downloads.map(({ download }) => [download.state, download.id]))

  const context = new MockApplicationContext({ sender: surface, replyDelayMs: 0 })
  if (answering) new DownloadsAnswers({ context }).register()
  setUp(context)
  jest.spyOn(context, 'send')

  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  mounted.push({ application, container, context })
  register(application, Components)
  render(inTheApp
    ? AppLayout.render({ surface, values: { section: 'downloads', version: '1.0.0' }, props: { sections: { downloads: DownloadsSection } } })
    : DownloadsSection.render({ surface, values: values(ids) }), container)
  await application.start()
  await settle()

  const element = container.querySelector(`[data-controller~="${DownloadsSection.identifier}"]`)
  return {
    element,
    section: application.getControllerForElementAndIdentifier(element, DownloadsSection.identifier),
    context,
    ids,
    sent: () => context.send.mock.calls.map(([event]) => event)
  }
}

afterEach(() => {
  mounted.splice(0).forEach(({ application, container, context }) => {
    context.stop()
    application.stop()
    container.remove()
  })
  BaseModel.useDatabase(null)
  jest.restoreAllMocks()
  window.history.replaceState(null, '', window.location.pathname)
})

const inside = (element, component) => element.querySelector(`[data-component="${component}"]`)
const allInside = (element, component) => [...element.querySelectorAll(`[data-component="${component}"]`)]
const rowsOf = element => [...element.querySelectorAll('li[data-download-id]')]
const rowIdsOf = element => rowsOf(element).map(row => row.dataset.downloadId)
const rowOf = (element, id) => element.querySelector(`li[data-download-id="${id}"]`)
const titleButtonOf = row => row.querySelector('button:has([data-component="common--list-item-title"])')
const inlineButtonsOf = row => allInside(row, 'common--icon-button').filter(button => !button.closest('[data-component="common--menu"]'))
const menuItemsOf = row => allInside(row, 'common--menu-item')
const detailOf = element => inside(element, 'downloads--download-detail')
const detailButtonsOf = element => allInside(detailOf(element), 'common--button').filter(button => !button.closest('[data-component="downloads--download-attempt"]'))
const headerOf = element => inside(element, 'layout--section-header')
const headingOf = element => headerOf(element).querySelector('h1')
const toastOf = element => inside(element, 'common--toast')
const bannerOf = element => inside(element, 'common--banner')
const pinnedOf = element => inside(element, 'layout--side-panel-pinned-area')
const statusOf = element => element.querySelector('span[role="status"]')
const sentOf = (sent, Event) => sent().filter(event => event instanceof Event)
const idsSent = (sent, Event) => sentOf(sent, Event).map(({ ids }) => ids)
// a DownloadChanged's fields for a download the section shows, with some of the download's changed
const changedOf = (element, id, changes) => ({
  download: { ...JSON.parse(element.getAttribute(DOWNLOADS_VALUE)).find(download => download.id === id), ...changes },
  attempt: JSON.parse(element.getAttribute(ATTEMPTS_VALUE))[id].at(-1)
})
const downloadStateOf = (element, id) => JSON.parse(element.getAttribute(DOWNLOADS_VALUE)).find(download => download.id === id).state

const openDownload = async (element, id) => {
  titleButtonOf(rowOf(element, id)).click()
  await settle()
}

const pickFilter = async (element, data) => {
  const selector = Object.entries(data).map(([key, value]) => `[data-${key}="${value}"]`).join('')
  inside(element, 'common--search-filter-bar').querySelector(`[data-component="common--menu-item"]${selector}`).click()
  await settle()
}

const search = async (element, query) => {
  const field = element.querySelector('input[type="search"]')
  field.value = query
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}

const pressInline = async (element, id, index) => {
  inlineButtonsOf(rowOf(element, id))[index].click()
  await settle()
}

describe('DownloadsSection', () => {
  describe('#connect', () => {
    test('shows the busy list, with no rows, until Downloads.List answers', async () => {
      jest.spyOn(ListManager, 'call').mockReturnValue(new Promise(() => {}))
      const { element } = await mountSection()

      expect(element.querySelector('ul[aria-busy="true"]')).not.toBeNull()
      expect(rowsOf(element)).toEqual([])
    })

    test('renders one row per download, newest first, each in its state', async () => {
      const { element, ids } = await mountSection()

      expect(rowIdsOf(element)).toEqual(STATES.map(state => ids[state]))
      expect(inside(element, 'common--list-count-bar')).not.toBeNull()
    })

    test('a failed download\'s row says why, and one under way shows its bar', async () => {
      const { element, ids } = await mountSection()

      expect(inside(rowOf(element, ids.failed), 'common--progress-bar')).toBeNull()
      // the sample's failed download is too large
      expect(rowOf(element, ids.failed).textContent).toContain(FAILURE_SENTENCES.TOO_LARGE)
      expect(inside(rowOf(element, ids.reading), 'common--progress-bar')).not.toBeNull()
      expect(inside(rowOf(element, ids.onYourRemarkable), 'common--progress-bar')).toBeNull()
    })

    test('shows the danger Blankslate when Downloads.List fails, and its button lists them again', async () => {
      const call = jest.spyOn(ListManager, 'call').mockRejectedValueOnce(new Error('the vault could not be read'))
      jest.spyOn(console, 'error').mockImplementation(() => {})
      const { element, ids } = await mountSection()
      const blankslate = inside(element, 'common--blankslate')

      expect(blankslate.dataset.variant).toBe('danger')
      expect(element.querySelector('ul[aria-label]')).toBeNull()

      inside(blankslate, 'common--button').click()
      await settle()

      expect(call).toHaveBeenCalledTimes(2)
      expect(rowIdsOf(element)).toEqual(STATES.map(state => ids[state]))
    })

    test('shows the empty Blankslate when there are no downloads, with no search and no list', async () => {
      const { element } = await mountSection({ seed: fixtures => { fixtures.downloads = [] } })

      expect(inside(element, 'common--blankslate').dataset.variant).toBe('default')
      expect(inside(element, 'common--search-filter-bar')).toBeNull()
      expect(element.querySelector('ul[aria-label]')).toBeNull()
    })

    test.each(['popup', 'sidePanel', 'manager'])('on the %s, renders the list in a Layout.Section, with no frame of its own', async surface => {
      const { element } = await mountSection({ surface })

      expect(inside(element, 'layout--section').dataset.surface).toBe(surface)
      expect(inside(element, 'layout--section').contains(element.querySelector('ul[aria-label]'))).toBe(true)
      expect(inside(element, 'layout--panel-frame')).toBeNull()
      expect(inside(element, 'layout--manager-page')).toBeNull()
    })

    test('on the side panel with no download open, pins the one sending, "Now"', async () => {
      const { element } = await mountSection({ surface: 'sidePanel' })
      const card = inside(pinnedOf(element), 'downloads--current-download-card')

      expect(card.getAttribute('data-yo-downloads--current-download-card-state-value')).toBe('sending')
    })

    test('on the side panel, with nothing under way, pins nothing', async () => {
      const { element } = await mountSection({
        surface: 'sidePanel',
        seed: fixtures => { fixtures.downloads = fixtures.downloads.filter(({ download }) => ['failed', 'onYourRemarkable'].includes(download.state)) }
      })

      expect(pinnedOf(element)).toBeNull()
    })

    test('in the Manager with no download open, shows the placeholder in the detail pane', async () => {
      const { element } = await mountSection({ surface: 'manager' })

      expect(inside(inside(element, 'layout--list-detail-layout'), 'common--blankslate')).not.toBeNull()
      expect(detailOf(element)).toBeNull()
    })

    test('with the cloud not connected, shows its Banner instead of the interrupted downloads\'', async () => {
      const { element } = await mountSection({ values: () => ({ cloudState: 'notConnected' }) })

      expect(bannerOf(element).dataset.variant).toBe('attention')
      expect(inside(bannerOf(element), 'common--button')).toBeNull()
    })

    test('with no download interrupted and the cloud connected, shows no Banner', async () => {
      const { element } = await mountSection({ seed: fixtures => { fixtures.downloads = fixtures.downloads.filter(({ download }) => download.state !== 'interrupted') } })

      expect(bannerOf(element)).toBeNull()
    })
  })

  describe('#disconnect', () => {
    test('stops following the broadcasts', async () => {
      const { element, context, ids } = await mountSection()
      const before = element.getAttribute(DOWNLOADS_VALUE)
      element.remove()
      await settle()

      context.publish(new DownloadsRemoved({ ids: [ids.failed] }, { sender: 'background' }))
      await settle()

      expect(element.getAttribute(DOWNLOADS_VALUE)).toBe(before)
    })
  })

  describe('following the broadcasts', () => {
    test('DownloadChanged replaces its row, and the pinned card follows', async () => {
      const { element, context, ids } = await mountSection({ surface: 'sidePanel' })
      const download = JSON.parse(element.getAttribute(DOWNLOADS_VALUE)).find(({ id }) => id === ids.sending)
      const attempt = JSON.parse(element.getAttribute(ATTEMPTS_VALUE))[ids.sending].at(-1)

      context.publish(new DownloadChanged({ download: { ...download, state: 'onYourRemarkable' }, attempt: { ...attempt, state: 'onYourRemarkable', finishedAt: attempt.startedAt } }, { sender: 'background' }))
      await settle()

      expect(rowIdsOf(element)).toEqual(STATES.map(state => ids[state]))
      expect(downloadStateOf(element, ids.sending)).toBe('onYourRemarkable')
      expect(inside(pinnedOf(element), 'downloads--current-download-card').getAttribute('data-yo-downloads--current-download-card-state-value')).toBe('reading')
    })

    test('DownloadChanged with a download the list doesn\'t have puts it in its place, newest first', async () => {
      const { element, context, ids } = await mountSection()
      const [newest] = JSON.parse(element.getAttribute(DOWNLOADS_VALUE))
      const download = { ...newest, id: 'download-spec-new', requestedAt: new Date().toISOString() }
      const attempt = { ...JSON.parse(element.getAttribute(ATTEMPTS_VALUE))[newest.id][0], id: 'attempt-spec-new', downloadId: download.id }

      context.publish(new DownloadChanged({ download, attempt }, { sender: 'background' }))
      await settle()

      expect(rowIdsOf(element)).toEqual(['download-spec-new', ...STATES.map(state => ids[state])])
    })

    test('DownloadsRemoved drops their rows and closes their details', async () => {
      const { element, context, ids } = await mountSection({ surface: 'manager', values: ids => ({ currentItemId: ids.failed }) })

      context.publish(new DownloadsRemoved({ ids: [ids.failed, ids.cancelled] }, { sender: 'background' }))
      await settle()

      expect(rowIdsOf(element)).toEqual(STATES.filter(state => !['failed', 'cancelled'].includes(state)).map(state => ids[state]))
      expect(detailOf(element)).toBeNull()
    })

    test('DownloadsRemoved closes the confirmation to remove one of them', async () => {
      const { element, context, ids } = await mountSection({ values: ids => ({ confirming: 'remove', removingId: ids.failed }) })

      context.publish(new DownloadsRemoved({ ids: [ids.failed] }, { sender: 'background' }))
      await settle()

      expect(element.querySelector('dialog').open).toBe(false)
    })
  })

  describe('#showDetails', () => {
    test('in the popup, drills in: the details instead of the list, focus on Back', async () => {
      const { element, ids } = await mountSection()

      await openDownload(element, ids.failed)

      expect(detailOf(element).dataset.downloadId).toBe(ids.failed)
      expect(element.querySelector('ul[aria-label]')).toBeNull()
      expect(document.activeElement.id).toBe(`${element.id}-back`)
    })

    test('in the popup, shows the details from the top, whatever the list was scrolled to', async () => {
      const { element, ids } = await mountSection()
      const scroll = jest.spyOn(window.Element.prototype, 'scrollTo')

      await openDownload(element, ids.failed)

      expect(scroll).toHaveBeenCalledTimes(1)
      expect(scroll.mock.contexts[0].contains(detailOf(element))).toBe(true)
      expect(scroll).toHaveBeenCalledWith({ top: 0 })
    })

    test('in the side panel, pins the details above the list, "Selected", focus on their title', async () => {
      const { element, ids } = await mountSection({ surface: 'sidePanel' })

      await openDownload(element, ids.onYourRemarkable)

      expect(pinnedOf(element).contains(detailOf(element))).toBe(true)
      expect(inside(pinnedOf(element), 'downloads--current-download-card')).toBeNull()
      expect(element.querySelector('ul[aria-label]')).not.toBeNull()
      expect(document.activeElement.id).toBe(`${detailOf(element).id}-title`)
    })

    test('in the Manager, shows the details in the pane and makes the row current', async () => {
      const { element, ids } = await mountSection({ surface: 'manager' })

      await openDownload(element, ids.failed)

      expect(inside(element, 'layout--list-detail-layout').contains(detailOf(element))).toBe(true)
      expect(rowOf(element, ids.failed).dataset.current).toBe('true')
    })

    test('the row menu\'s "Details and log" opens them too', async () => {
      const { element, ids } = await mountSection({ surface: 'manager' })

      menuItemsOf(rowOf(element, ids.cancelled)).find(item => item.dataset.action.includes('#showDetails')).click()
      await settle()

      expect(detailOf(element).dataset.downloadId).toBe(ids.cancelled)
    })

    test('currentItemId opens a download as the row does', async () => {
      const { element, ids } = await mountSection({ surface: 'manager', values: ids => ({ currentItemId: ids.paused }) })

      expect(detailOf(element).dataset.downloadId).toBe(ids.paused)
    })

    test('the details hold the state\'s actions, "Open the link" as a real link, and Remove once it finished', async () => {
      const { element } = await mountSection({ surface: 'manager', values: ids => ({ currentItemId: ids.failed }) })
      const buttons = detailButtonsOf(element)

      expect(buttons).toHaveLength(3)
      expect(buttons[0].dataset.variant).toBe('primary')
      expect(buttons[1].tagName).toBe('A')
      expect(buttons[1].getAttribute('href')).toBe('https://council.example/minutes/october.pdf')
    })
  })

  describe('#closeDetails', () => {
    test('in the popup, Back shows the list again, with the filters kept and focus on the row', async () => {
      const { element, ids } = await mountSection()
      await pickFilter(element, { filter: 'state', state: 'failed' })
      await openDownload(element, ids.failed)

      element.querySelector(`#${element.id}-back`).click()
      await settle()

      expect(detailOf(element)).toBeNull()
      expect(rowIdsOf(element)).toEqual([ids.failed])
      expect(document.activeElement).toBe(titleButtonOf(rowOf(element, ids.failed)))
    })

    test('in the side panel, Close unpins the details, and the download under way is pinned again', async () => {
      const { element, ids } = await mountSection({ surface: 'sidePanel', values: ids => ({ currentItemId: ids.cancelled }) })

      inside(pinnedOf(element), 'common--icon-button').click()
      await settle()

      expect(detailOf(element)).toBeNull()
      expect(inside(pinnedOf(element), 'downloads--current-download-card')).not.toBeNull()
      expect(document.activeElement).toBe(titleButtonOf(rowOf(element, ids.cancelled)))
    })
  })

  describe('#pause', () => {
    test('triggers Downloads.Pause with the row\'s download, which then shows paused, and a Toast says so', async () => {
      const { element, ids, sent } = await mountSection()

      await pressInline(element, ids.reading, 0)

      expect(idsSent(sent, PauseDownloads)).toEqual([[ids.reading]])
      expect(downloadStateOf(element, ids.reading)).toBe('paused')
      expect(toastOf(element).dataset.variant).toBe('default')
    })

    test('a failure shows the danger Toast', async () => {
      const { element, ids } = await mountSection({ answering: false })

      await pressInline(element, ids.reading, 0)

      expect(toastOf(element).dataset.variant).toBe('danger')
      expect(toastOf(element).textContent.trim()).not.toBe('')
    })
  })

  describe('#resume', () => {
    test('triggers Downloads.Resume with the row\'s download', async () => {
      const { element, ids, sent } = await mountSection()

      await pressInline(element, ids.paused, 0)

      expect(idsSent(sent, ResumeDownloads)).toEqual([[ids.paused]])
      expect(downloadStateOf(element, ids.paused)).toBe('reading')
    })
  })

  describe('#cancel', () => {
    test('triggers Downloads.Cancel with the row\'s download, with no confirmation', async () => {
      const { element, ids, sent } = await mountSection()

      await pressInline(element, ids.queued, 0)

      expect(idsSent(sent, CancelDownloads)).toEqual([[ids.queued]])
      expect(element.querySelector('dialog[open]')).toBeNull()
      expect(downloadStateOf(element, ids.queued)).toBe('cancelled')
    })
  })

  describe('#restart', () => {
    test('"Try again" triggers Downloads.Restart with the row\'s download', async () => {
      const { element, ids, sent } = await mountSection()

      await pressInline(element, ids.failed, 0)

      expect(idsSent(sent, RestartDownloads)).toEqual([[ids.failed]])
      expect(downloadStateOf(element, ids.failed)).toBe('queued')
    })

    test('a reason in the reply shows the danger Toast', async () => {
      const { element, ids } = await mountSection({
        answering: false,
        setUp: context => context.answer(RestartDownloads, event => context.replyTo(event, DownloadsUpdated, { succeeded: [], failed: [{ id: event.ids[0], reason: 'NOT_RETRYABLE' }] }))
      })

      await pressInline(element, ids.failed, 0)

      expect(toastOf(element).dataset.variant).toBe('danger')
    })
  })

  describe('#askToRemove', () => {
    test('opens the confirmation from the row\'s menu, and triggers nothing', async () => {
      const { element, ids, sent } = await mountSection()

      menuItemsOf(rowOf(element, ids.failed)).at(-1).click()
      await settle()

      expect(element.querySelector('dialog').open).toBe(true)
      expect(sentOf(sent, RemoveDownloads)).toEqual([])
    })

    test('a download under way has no "Remove from the list…"', async () => {
      const { element, ids } = await mountSection()

      expect(menuItemsOf(rowOf(element, ids.reading)).filter(item => item.dataset.variant === 'danger')).toEqual([])
    })
  })

  describe('#confirm', () => {
    test('removing one triggers Downloads.Remove, its row goes, a Toast says so and focus goes to the next row', async () => {
      const { element, ids, sent } = await mountSection({ values: ids => ({ confirming: 'remove', removingId: ids.cancelled }) })
      const [, confirm] = element.querySelector('dialog').querySelectorAll('button')

      confirm.click()
      await settle()

      expect(idsSent(sent, RemoveDownloads)).toEqual([[ids.cancelled]])
      expect(rowIdsOf(element)).not.toContain(ids.cancelled)
      expect(toastOf(element).dataset.variant).toBe('default')
      expect(document.activeElement).toBe(titleButtonOf(rowOf(element, ids.interrupted)))
    })

    test('removing the finished ones triggers Downloads.Clear, and the ones under way stay', async () => {
      const { element, ids, sent } = await mountSection({ values: () => ({ confirming: 'clear' }) })
      const [, confirm] = element.querySelector('dialog').querySelectorAll('button')

      confirm.click()
      await settle()

      expect(sentOf(sent, ClearHistory)).toHaveLength(1)
      expect(rowIdsOf(element)).toEqual(['reading', 'sending', 'queued', 'paused'].map(state => ids[state]))
    })

    test('removing the last download moves focus to the section\'s title', async () => {
      const { element, ids } = await mountSection({
        seed: fixtures => { fixtures.downloads = fixtures.downloads.filter(({ download }) => download.state === 'failed') },
        values: ids => ({ confirming: 'remove', removingId: ids.failed })
      })
      const [, confirm] = element.querySelector('dialog').querySelectorAll('button')

      confirm.click()
      await settle()

      expect(rowOf(element, ids.failed)).toBeNull()
      expect(document.activeElement).toBe(headingOf(element))
    })

    test('focus waits for the row to go: a change that comes first leaves it where it is', async () => {
      let removal
      const { element, context, ids } = await mountSection({
        values: ids => ({ confirming: 'remove', removingId: ids.cancelled }),
        setUp: context => context.answer(RemoveDownloads, event => {
          removal = event
          return context.replyTo(event, DownloadsUpdated, { succeeded: event.ids, failed: [] })
        })
      })
      const [, confirm] = element.querySelector('dialog').querySelectorAll('button')
      confirm.click()
      await settle()
      const focused = document.activeElement

      context.publish(new DownloadChanged(changedOf(element, ids.reading, { name: 'Renamed while it was removed' }), { sender: 'background' }))
      await settle()

      expect(document.activeElement).toBe(focused)

      context.publish(new DownloadsRemoved({ ids: removal.ids }, { sender: 'background' }))
      await settle()

      expect(document.activeElement).toBe(titleButtonOf(rowOf(element, ids.interrupted)))
    })
  })

  describe('#stopAsking', () => {
    test('"Keep it" closes the confirmation and triggers nothing', async () => {
      const { element, sent } = await mountSection({ values: ids => ({ confirming: 'remove', removingId: ids.failed }) })
      const [keep] = element.querySelector('dialog').querySelectorAll('button')

      keep.click()
      await settle()

      expect(element.querySelector('dialog').open).toBe(false)
      expect(sentOf(sent, RemoveDownloads)).toEqual([])
    })
  })

  describe('#askToClear', () => {
    test('More\'s "Remove finished downloads…" opens the confirmation', async () => {
      const { element } = await mountSection()

      menuItemsOf(headerOf(element)).at(-1).click()
      await settle()

      expect(element.querySelector('dialog').open).toBe(true)
    })

    test('with nothing finished, the item is inactive', async () => {
      const { element } = await mountSection({ seed: fixtures => { fixtures.downloads = fixtures.downloads.slice(0, 2) } })

      expect(menuItemsOf(headerOf(element)).at(-1).dataset.inactive).toBe('true')
    })
  })

  describe('#resumeAll', () => {
    test('triggers Downloads.Resume with every paused or interrupted download', async () => {
      const { element, ids, sent } = await mountSection()

      menuItemsOf(headerOf(element))[0].click()
      await settle()

      expect(idsSent(sent, ResumeDownloads)).toEqual([[ids.paused, ids.interrupted]])
    })
  })

  describe('#pauseAll', () => {
    test('triggers Downloads.Pause with every download under way', async () => {
      const { element, ids, sent } = await mountSection()

      menuItemsOf(headerOf(element))[1].click()
      await settle()

      expect(idsSent(sent, PauseDownloads)).toEqual([[ids.reading, ids.sending, ids.queued]])
    })
  })

  describe('#resumeInterrupted', () => {
    test('the Banner\'s button triggers Downloads.Resume with the interrupted downloads, and the Banner goes', async () => {
      const { element, ids, sent } = await mountSection()

      inside(bannerOf(element), 'common--button').click()
      await settle()

      expect(idsSent(sent, ResumeDownloads)).toEqual([[ids.interrupted]])
      expect(bannerOf(element)).toBeNull()
    })
  })

  describe('#openInDocuments', () => {
    test('asks the app layout for the Documents section, at the download\'s document', async () => {
      const { element, ids } = await mountSection()
      const navigations = []
      element.addEventListener('yo-downloads--downloads-section:navigate', event => navigations.push(event.detail))

      await pressInline(element, ids.onYourRemarkable, 0)

      expect(navigations).toEqual([{ section: 'documents', currentItemId: 'remarkable-document-fixture' }])
    })

    test('in the app layout, the Documents section shows, at the document', async () => {
      jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
      const { element, ids } = await mountSection({ inTheApp: true })

      await pressInline(element, ids.onYourRemarkable, 0)

      expect(window.location.hash).toBe('#documents/remarkable-document-fixture')
      expect(document.querySelector('main h1').textContent.trim()).toBe('Documents')
    })
  })

  describe('#newDownload', () => {
    test('the empty list\'s button asks the app layout for the New download section', async () => {
      const { element } = await mountSection({ seed: fixtures => { fixtures.downloads = [] } })
      const navigations = []
      element.addEventListener('yo-downloads--downloads-section:navigate', event => navigations.push(event.detail))

      inside(inside(element, 'common--blankslate'), 'common--button').click()

      expect(navigations).toEqual([{ section: 'new-download' }])
    })
  })

  describe('#openTheLink', () => {
    test('opens the download\'s link in a new tab', async () => {
      const open = jest.spyOn(window, 'open').mockImplementation(() => null)
      const { element, ids } = await mountSection()

      menuItemsOf(rowOf(element, ids.failed)).find(item => item.dataset.action.includes('#openTheLink')).click()

      expect(open).toHaveBeenCalledWith('https://council.example/minutes/october.pdf', '_blank', 'noopener')
    })
  })

  describe('#searchChanged', () => {
    test('the rows follow the search over the title and the link, and the status region says the count', async () => {
      const { element, ids } = await mountSection()

      await search(element, 'council.example')

      expect(rowIdsOf(element)).toEqual([ids.failed])
      expect(statusOf(element).textContent).toContain('1')
    })

    test('no match shows the no-results Blankslate, whose button clears the search and the filters', async () => {
      const { element } = await mountSection()
      await pickFilter(element, { filter: 'state', state: 'cancelled' })
      await search(element, 'invoice')

      expect(rowsOf(element)).toEqual([])
      inside(inside(element, 'common--blankslate'), 'common--button').click()
      await settle()

      expect(rowsOf(element)).toHaveLength(STATES.length)
      expect(allInside(element, 'common--label')).toEqual([])
    })
  })

  describe('#filterChanged', () => {
    test('a state keeps its downloads, and shows its token', async () => {
      const { element, ids } = await mountSection()

      await pickFilter(element, { filter: 'state', state: 'inProgress' })

      expect(rowIdsOf(element)).toEqual(['reading', 'sending', 'queued', 'paused', 'interrupted'].map(state => ids[state]))
      expect(allInside(inside(element, 'common--search-filter-bar'), 'common--label')).toHaveLength(1)
    })

    test('when keeps the downloads asked for in that time', async () => {
      const { element, ids } = await mountSection({
        seed: fixtures => {
          fixtures.downloads.forEach(({ download }) => { download.requestedAt = '2020-01-01T10:00:00.000Z' })
          fixtures.downloads[0].download.requestedAt = new Date().toISOString()
        }
      })

      await pickFilter(element, { filter: 'period', period: 'last7Days' })

      expect(rowIdsOf(element)).toEqual([ids.reading])
    })
  })

  describe('#removeFilter', () => {
    test('a token\'s remove takes its filter off', async () => {
      const { element } = await mountSection({ values: () => ({ stateFilters: ['failed'] }) })

      inside(inside(element, 'common--search-filter-bar'), 'common--label').querySelector('button').click()
      await settle()

      expect(rowsOf(element)).toHaveLength(STATES.length)
    })
  })

  describe('#clearFilters', () => {
    test('takes every filter off and keeps the search', async () => {
      const { section, element } = await mountSection({ values: () => ({ stateFilters: ['failed', 'cancelled'], period: 'today', query: 'e' }) })

      section.clearFilters()
      await settle()

      expect(section.stateFiltersValue).toEqual([])
      expect(section.periodValue).toBe('any')
      expect(element.querySelector('input[type="search"]').value).toBe('e')
    })
  })
})
