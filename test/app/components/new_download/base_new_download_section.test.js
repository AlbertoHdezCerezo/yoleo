/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { deserialize, serialize } from 'node:v8'
import { IDBFactory } from 'fake-indexeddb'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { ListManager } from '../../../../src/app/managers/folders/list_manager.js'
import { ScanManager } from '../../../../src/app/managers/pages/scan_manager.js'
import { DATABASE_STORES, DATABASE_VERSION } from '../../../../src/app/models/database_schema.js'
import { DownloadsAnswers } from '../../../../src/app/context/mock/downloads_answers.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures, SampleLinks } from '../../../../src/app/context/mock/mock_fixtures.js'
import { provideContext } from '../../../../src/app/context/provided_context.js'
import { NoAccount } from '../../../../src/app/events/account/no_account.js'
import { DownloadStarted } from '../../../../src/app/events/downloads/download_started.js'
import { PreviewDownload } from '../../../../src/app/events/downloads/preview_download.js'
import { StartDownload } from '../../../../src/app/events/downloads/start_download.js'
import { NoAccountError } from '../../../../src/app/models/errors.js'
import { NoPageError } from '../../../../src/app/managers/pages/errors.js'
import { PageUnreadableError } from '../../../../src/lib/browser/index.js'
import { DocumentLink } from '../../../../src/lib/link_scraper/document_link.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { FolderTree } from '../../../../src/lib/remarkable_cloud/base_api/folder_tree.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

/** The New download section of each surface, which the spec renders for its surface. */
const SECTIONS = {
  popup: Components.Surfaces.Popup.Sections.NewDownloadSection,
  sidePanel: Components.Surfaces.SidePanel.Sections.NewDownloadSection,
  manager: Components.Surfaces.Manager.Sections.NewDownloadSection
}

// jsdom has no structuredClone, which the mock context copies events with, as they cross to the page
globalThis.structuredClone ??= value => deserialize(serialize(value))

// Replies come at once; each await in the view is a tick: more ticks than any action takes.
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const settle = () => Array.from({ length: 20 }).reduce(previous => previous.then(tick), Promise.resolve())

/** @type {Array<{ application: Application, container: HTMLElement }>} */
const mounted = []

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})
beforeEach(async () => {
  stubPopoverMethods()
  BaseModel.useDatabase(await Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
})
afterEach(() => {
  mounted.splice(0).forEach(({ application, container }) => {
    // every state the view went through rendered: a component's rule never broke
    expect(application.handleError.mock.calls.filter(([error]) => error instanceof ArgumentError)).toEqual([])
    application.stop()
    container.remove()
  })
  restorePopoverMethods()
  jest.restoreAllMocks()
  BaseModel.useDatabase(null)
  BaseModel.usePublisher(null)
})

/**
 * Mounts the view under an element its context is provided to, as a page does: the page's scan and the folders come
 * from the sample fixtures, the Downloads managers from DownloadsAnswers, reading the test's vault.
 *
 * @param {object} [options]
 * @param {string} [options.surface]
 * @param {object} [options.values] the view's values
 * @param {(fixtures: MockFixtures) => void} [options.seed] changes the fixtures before they are saved
 * @param {() => Promise<object[]>} [options.scan] what Pages.Scan does
 * @param {(options: { parentId: string|null }) => Promise<object[]>} [options.listFolders] what Folders.List does
 * @param {(context: MockApplicationContext) => void} [options.setUp] more answers, after DownloadsAnswers'
 */
const mountView = async ({ surface = 'popup', values = {}, seed = () => {}, scan, listFolders, setUp = () => {} } = {}) => {
  const context = new MockApplicationContext({ sender: surface, replyDelayMs: 0 })
  // the sample notices publish their events as they are saved
  BaseModel.usePublisher(context)
  const fixtures = MockFixtures.sample()
  fixtures.downloads = []
  seed(fixtures)
  await fixtures.save()

  jest.spyOn(ScanManager, 'call').mockImplementation(scan ?? (async () => fixtures.pageLinks))
  jest.spyOn(ListManager, 'call').mockImplementation(listFolders ?? (async ({ parentId }) => new FolderTree(fixtures.folders).childrenOf(parentId)))

  new DownloadsAnswers({ context, previews: fixtures.previews }).register()
  setUp(context)
  jest.spyOn(context, 'send')

  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  application.handleError = jest.fn()
  mounted.push({ application, container })
  register(application, Components)
  const Section = SECTIONS[surface]
  const navigations = []
  container.addEventListener(`${Section.identifier}:switch-section`, ({ detail }) => navigations.push(detail))
  render(Section.render({ values }), container)
  await application.start()
  await settle()

  const element = container.firstElementChild
  return {
    element,
    application,
    view: application.getControllerForElementAndIdentifier(element, Section.identifier),
    context,
    navigations,
    sent: () => context.send.mock.calls.map(([event]) => event)
  }
}

const inside = (element, component) => element.querySelector(`[data-component="${component}"]`)
const pageListOf = element => inside(element, 'new-download--page-document-list')
const rowsOf = element => [...pageListOf(element).querySelectorAll('[data-url]')]
const rowOf = (element, url) => rowsOf(element).find(row => row.dataset.url === url)
const formOf = element => inside(element, 'new-download--download-form')
const checksOf = element => [...element.querySelectorAll('[data-component="new-download--download-check"]')]
const pickerOf = element => inside(element, 'ui--folder-picker')
const fieldOf = element => element.querySelector('input[type="url"]')
const flagsOf = element => [...element.querySelectorAll('[data-component="ui--checkbox"] input')]
const buttonNamed = (element, words) => [...element.querySelectorAll('button')].find(button => button.textContent.includes(words))

/** Opens a row of the page by clicking its title. */
const pick = async (element, url) => {
  rowOf(element, url).querySelector('button').click()
  await settle()
}

/** Types the text in the link field, a letter at a time, as a reader does. */
const type = async (element, text) => {
  const input = fieldOf(element)
  ;[...text].forEach((letter, index) => {
    input.value = text.slice(0, index + 1)
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText', data: letter }))
  })
  await settle()
}

/** Pastes the text in the link field. */
const paste = async (element, text) => {
  const input = fieldOf(element)
  input.value = text
  input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
  await settle()
}

/** Leaves the link field after changing it: the browser sends the field's `change`. */
const leave = async element => {
  fieldOf(element).dispatchEvent(new window.Event('change', { bubbles: true }))
  await settle()
}

/** Leaves the link field without changing it: the browser sends `focusout` alone. */
const tabAway = async element => {
  fieldOf(element).dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }))
  await settle()
}

const send = async element => {
  formOf(element).requestSubmit()
  await settle()
}

describe('BaseNewDownloadSection', () => {
  beforeAll(() => {
    window.HTMLFormElement.prototype.requestSubmit ??= function () {
      this.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }
  })

  describe('.render', () => {
    test.each(['popup', 'sidePanel', 'manager'])('draws a Layout.Section on the %s, its title the only h1', async (surface) => {
      const { element } = await mountView({ surface })

      expect(inside(element, 'layout--section')).not.toBeNull()
      expect([...element.querySelectorAll('h1')]).toHaveLength(1)
    })

    test.each([
      ['sidePanel', true],
      ['popup', false],
      ['manager', false]
    ])('pins the open document above the list on the %s: %s', async (surface, pinned) => {
      const { element } = await mountView({ surface })

      expect(Boolean(inside(element, 'layout--side-panel-pinned-area'))).toBe(pinned)
    })
  })

  describe('#connect', () => {
    test('scans the page with Pages.Scan, and shows its documents in page order', async () => {
      const { element } = await mountView()

      expect(ScanManager.call).toHaveBeenCalledTimes(1)
      expect(pageListOf(element).dataset.status).toBe('found')
      expect(rowsOf(element).map(row => row.dataset.url)).toEqual([SampleLinks.PAPER, SampleLinks.SUPPLEMENTARY, SampleLinks.SLIDES])
    })

    test('is looking until the scan answers', async () => {
      const { element } = await mountView({ scan: () => new Promise(() => {}) })

      expect(pageListOf(element).dataset.status).toBe('looking')
    })

    test('shows none when the page links to no document', async () => {
      const { element } = await mountView({ scan: async () => [] })

      expect(pageListOf(element).dataset.status).toBe('none')
    })

    test.each([
      ['PageUnreadableError', new PageUnreadableError('a browser page')],
      ['NoPageError', new NoPageError('no tab')]
    ])('shows the page unavailable for a %s, and reports nothing', async (name, error) => {
      const { element, application } = await mountView({ scan: async () => { throw error } })

      expect(pageListOf(element).dataset.status).toBe('unavailable')
      expect(application.handleError).not.toHaveBeenCalled()
    })

    test('shows the page unavailable for any other error, and reports it', async () => {
      const error = new TypeError('a bug')
      const { element, application } = await mountView({ scan: async () => { throw error } })

      expect(pageListOf(element).dataset.status).toBe('unavailable')
      expect(application.handleError).toHaveBeenCalledWith(error, expect.any(String), expect.anything())
    })

    test('in the Manager, the list is captioned as the tab it came from', async () => {
      const { element } = await mountView({ surface: 'manager' })

      expect(pageListOf(element).querySelector('p')).not.toBeNull()
    })

    test('in the Manager with no tab, the list has no caption', async () => {
      const { element } = await mountView({ surface: 'manager', scan: async () => { throw new NoPageError('no tab') } })

      expect(pageListOf(element).querySelector('h2 + p')).toBeNull()
    })

    test('ignores a scan that answers after the view went away', async () => {
      const scan = {}
      const { element, view } = await mountView({ scan: () => new Promise(resolve => { scan.resolve = resolve }) })
      element.remove()
      await settle()

      scan.resolve([])
      await settle()

      expect(view.pageStatusValue).toBe('looking')
    })
  })

  describe('#linkChanged', () => {
    test('a web address pasted in opens the document and previews it', async () => {
      const { element, sent } = await mountView()

      await paste(element, ` ${SampleLinks.PAPER} `)

      const previews = sent().filter(event => event instanceof PreviewDownload)
      expect(previews.map(({ link }) => link)).toEqual([SampleLinks.PAPER])
      expect(element.querySelector('section[data-open="true"] form')).not.toBeNull()
    })

    test('other text triggers nothing', async () => {
      const { element, sent } = await mountView()

      await type(element, 'arxiv.org/pdf')

      expect(sent()).toEqual([])
      expect(formOf(element)).toBeNull()
    })

    test('a web address typed in previews nothing until the field is left, then previews it once', async () => {
      const { element, sent } = await mountView()

      await type(element, SampleLinks.PAPER)
      expect(sent()).toEqual([])

      await leave(element)
      expect(sent().filter(event => event instanceof PreviewDownload).map(({ link }) => link)).toEqual([SampleLinks.PAPER])
    })

    test('while a pasted document is open, the page list folds away', async () => {
      const { element } = await mountView()

      await paste(element, SampleLinks.PAPER)

      expect(pageListOf(element).dataset.collapsible).toBe('true')
    })
  })

  describe('#linkLeft', () => {
    test('text that is not a web address marks the field invalid, with its message', async () => {
      const { element, context } = await mountView()
      const answer = jest.fn()
      context.answer(PreviewDownload, answer)

      await type(element, 'arxiv.org/pdf')
      await leave(element)

      expect(fieldOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(document.getElementById(fieldOf(element).getAttribute('aria-describedby'))).not.toBeNull()
      expect(answer).not.toHaveBeenCalled()
    })

    test('a web address, or nothing, is no error', async () => {
      const { element } = await mountView()

      await leave(element)
      await type(element, SampleLinks.PAPER)
      await leave(element)

      expect(fieldOf(element).hasAttribute('aria-invalid')).toBe(false)
    })

    test('leaving the field without changing it does not open a closed document again', async () => {
      const { element, sent } = await mountView({ surface: 'sidePanel' })
      await paste(element, SampleLinks.PAPER)
      inside(element, 'layout--side-panel-pinned-area').querySelector('[data-component="ui--icon-button"]').click()
      await settle()

      await tabAway(element)

      expect(sent().filter(event => event instanceof PreviewDownload)).toHaveLength(1)
      expect(formOf(element)).toBeNull()
    })

    test('typing again clears the error', async () => {
      const { element } = await mountView()
      await type(element, 'arxiv.org/pdf')
      await leave(element)

      await type(element, 'arxiv.org/pdf/1')

      expect(fieldOf(element).hasAttribute('aria-invalid')).toBe(false)
    })
  })

  describe('#openDocument', () => {
    test('in the popup, the row opens in place: ready with the proposed name and folder', async () => {
      const { element, sent } = await mountView()

      await pick(element, SampleLinks.PAPER)

      const row = rowOf(element, SampleLinks.PAPER)
      expect(sent().filter(event => event instanceof PreviewDownload).map(({ link }) => link)).toEqual([SampleLinks.PAPER])
      expect(row.querySelector('form').dataset.phase).toBe('ready')
      expect(row.querySelector('form input').value).toBe('Attention Is All You Need')
      expect(pickerOf(row).querySelector('button').textContent).toContain('/YoLeo')
    })

    test('reads while the preview has not answered', async () => {
      const { element } = await mountView({ setUp: context => context.answer(PreviewDownload, () => new Promise(() => {})) })

      await pick(element, SampleLinks.PAPER)

      expect(formOf(element).dataset.phase).toBe('reading')
    })

    test.each(['sidePanel', 'manager'])('in the %s, the row becomes current and its form shows apart from the list', async surface => {
      const { element } = await mountView({ surface })

      await pick(element, SampleLinks.PAPER)

      expect(rowOf(element, SampleLinks.PAPER).dataset.current).toBe('true')
      expect(pageListOf(element).querySelector('form')).toBeNull()
      expect(formOf(element).dataset.phase).toBe('ready')
    })

    test('in the Manager, the form shows the file and author of the preview', async () => {
      const { element } = await mountView({ surface: 'manager' })

      await pick(element, SampleLinks.PAPER)

      expect(inside(formOf(element), 'ui--description-list')).not.toBeNull()
    })

    test.each([
      ['unreadable', SampleLinks.UNREADABLE, true],
      ['offline', SampleLinks.OFFLINE, true],
      ['webPage', SampleLinks.WEB_PAGE, false],
      ['unsupportedFormat', SampleLinks.UNSUPPORTED_FORMAT, false]
    ])('a %s check shows the checks without the form, with Try again when the link may read again', async (kind, url, readAgain) => {
      const { element } = await mountView()

      await paste(element, url)

      expect(formOf(element)).toBeNull()
      expect(checksOf(element).map(check => check.dataset.tone)).toEqual(['danger'])
      expect(Boolean(buttonNamed(element, 'Try again'))).toBe(readAgain)
    })

    test('an unsupported format shows its preview above the checks', async () => {
      const { element } = await mountView()

      await paste(element, SampleLinks.UNSUPPORTED_FORMAT)

      expect(inside(element, 'new-download--document-preview')).not.toBeNull()
    })

    test('a blocking check of a row, in the popup, shows in the open row', async () => {
      const missing = new DocumentLink({ url: SampleLinks.UNREADABLE, format: 'pdf', text: 'Missing' })
      const { element } = await mountView({ scan: async () => [missing] })

      await pick(element, SampleLinks.UNREADABLE)

      expect(checksOf(rowOf(element, SampleLinks.UNREADABLE))).toHaveLength(1)
    })

    test('the checks that do not block show in the form', async () => {
      const { element } = await mountView()

      await paste(element, SampleLinks.SEVERAL)

      expect(formOf(element).dataset.phase).toBe('ready')
      expect(checksOf(formOf(element)).map(check => check.dataset.tone)).toEqual(['attention', 'attention', 'attention'])
    })

    test('NoAccount shows setting YoLeo up first, in place of the form', async () => {
      const { element } = await mountView({ seed: fixtures => { fixtures.account = null } })

      await pick(element, SampleLinks.PAPER)

      expect(formOf(element)).toBeNull()
      expect(inside(rowOf(element, SampleLinks.PAPER), 'ui--blankslate')).not.toBeNull()
    })

    test('EventFailed shows the couldn’t-read check, with Try again', async () => {
      const { element } = await mountView({ setUp: context => context.answer(PreviewDownload, () => { throw new Error('no run') }) })

      await pick(element, SampleLinks.PAPER)

      expect(formOf(element)).toBeNull()
      expect(checksOf(element).map(check => check.dataset.tone)).toEqual(['danger'])
      expect(buttonNamed(element, 'Try again')).toBeDefined()
    })

    test('opening another closes the first', async () => {
      const { element } = await mountView()
      await pick(element, SampleLinks.PAPER)

      await pick(element, SampleLinks.SLIDES)

      expect(rowOf(element, SampleLinks.PAPER).querySelector('form')).toBeNull()
      expect(rowOf(element, SampleLinks.SLIDES).querySelector('form')).not.toBeNull()
    })

    test('in the popup, picking the open row again folds it', async () => {
      const { element } = await mountView()
      await pick(element, SampleLinks.PAPER)

      await pick(element, SampleLinks.PAPER)

      expect(formOf(element)).toBeNull()
    })

    test('a preview that answers after another document was opened is ignored', async () => {
      const pending = []
      const { element, context } = await mountView({
        setUp: context => context.answer(PreviewDownload, event => new Promise(resolve => pending.push({ event, resolve })))
      })
      await pick(element, SampleLinks.PAPER)
      await pick(element, SampleLinks.SLIDES)

      const [first] = pending
      first.resolve(context.replyTo(first.event, NoAccount))
      await settle()

      expect(inside(element, 'ui--blankslate')).toBeNull()
      expect(formOf(element).dataset.phase).toBe('reading')
    })
  })

  describe('#closeDocument', () => {
    test('in the side panel, Close empties the pinned area and gives focus back to the row', async () => {
      const { element } = await mountView({ surface: 'sidePanel' })
      await pick(element, SampleLinks.PAPER)

      inside(element, 'layout--side-panel-pinned-area').querySelector('[data-component="ui--icon-button"]').click()
      await settle()

      expect(formOf(element)).toBeNull()
      expect(inside(element, 'layout--side-panel-pinned-area').textContent).toContain('Pick a document or paste a link')
      expect(document.activeElement).toBe(rowOf(element, SampleLinks.PAPER).querySelector('button'))
    })

    test('in the side panel, a row opened after Close opens in the pinned area, with no render error', async () => {
      const { element, application } = await mountView({ surface: 'sidePanel' })
      await pick(element, SampleLinks.PAPER)
      inside(element, 'layout--side-panel-pinned-area').querySelector('[data-component="ui--icon-button"]').click()
      await settle()

      await pick(element, SampleLinks.SLIDES)

      const pinned = inside(element, 'layout--side-panel-pinned-area')
      expect(inside(pinned, 'ui--blankslate')).toBeNull()
      expect(formOf(pinned).dataset.phase).toBe('ready')
      expect(application.handleError).not.toHaveBeenCalled()
    })
  })

  describe('#readAgain', () => {
    test('triggers the preview of the same link again', async () => {
      const { element, sent } = await mountView()
      await paste(element, SampleLinks.OFFLINE)

      buttonNamed(element, 'Try again').click()
      await settle()

      expect(sent().filter(event => event instanceof PreviewDownload).map(({ link }) => link)).toEqual([SampleLinks.OFFLINE, SampleLinks.OFFLINE])
    })
  })

  describe('#listFolder', () => {
    test('the first ready form lists the top level, and the picker gets its folders', async () => {
      const { element } = await mountView()

      await pick(element, SampleLinks.PAPER)

      expect(ListManager.call).toHaveBeenCalledWith({ parentId: null })
      expect(pickerOf(element).dataset.loading).toBe('false')
      expect(pickerOf(element).dataset.unavailable).toBe('false')
    })

    test('lists a folder’s children when the picker opens it', async () => {
      const { element, view } = await mountView()
      await pick(element, SampleLinks.PAPER)

      view.listFolder({ detail: { id: 'folder-yoleo' } })
      await settle()

      expect(ListManager.call).toHaveBeenLastCalledWith({ parentId: 'folder-yoleo' })
      expect(view.folderLevelsValue['folder-yoleo'].map(({ path }) => path)).toEqual(['/YoLeo/Papers'])
    })

    test.each([
      ['NoAccountError', new NoAccountError('none')],
      ['a CloudError', new BaseApi.NetworkError('offline')]
    ])('%s makes the picker unavailable, and reports nothing', async (name, error) => {
      const { element, application } = await mountView({ listFolders: async () => { throw error } })

      await pick(element, SampleLinks.PAPER)

      expect(pickerOf(element).dataset.unavailable).toBe('true')
      expect(application.handleError).not.toHaveBeenCalled()
    })

    test('after the cloud failed, the next ready document lists the top level again', async () => {
      const calls = [async () => { throw new BaseApi.NetworkError('offline') }, async () => new FolderTree([]).childrenOf(null)]
      const { element } = await mountView({ listFolders: () => calls.shift()() })
      await pick(element, SampleLinks.PAPER)

      await pick(element, SampleLinks.SLIDES)

      expect(ListManager.call).toHaveBeenCalledTimes(2)
      expect(pickerOf(element).dataset.unavailable).toBe('false')
    })

    test('any other error makes the picker unavailable, and is reported', async () => {
      const error = new TypeError('a bug')
      const { element, application } = await mountView({ listFolders: async () => { throw error } })

      await pick(element, SampleLinks.PAPER)

      expect(pickerOf(element).dataset.unavailable).toBe('true')
      expect(application.handleError).toHaveBeenCalledWith(error, expect.any(String), expect.anything())
    })
  })

  describe('#folderChosen', () => {
    test('a folder other than the proposed one shows the flags; the proposed one hides them', async () => {
      const { element, view } = await mountView()
      await pick(element, SampleLinks.PAPER)

      view.folderChosen({ detail: { id: 'folder-papers', path: '/Papers' } })
      await settle()
      expect(flagsOf(element)).toHaveLength(2)

      view.folderChosen({ detail: { id: 'folder-yoleo', path: '/YoLeo' } })
      await settle()
      expect(flagsOf(element)).toHaveLength(0)
    })
  })

  describe('#startDownload', () => {
    test('a name left empty sends nothing', async () => {
      const { element, sent } = await mountView()
      await pick(element, SampleLinks.PAPER)
      const name = formOf(element).querySelector('input')
      name.value = ' '
      name.dispatchEvent(new Event('input', { bubbles: true }))
      await settle()

      await send(element)

      expect(sent().filter(event => event instanceof StartDownload)).toEqual([])
      expect(formOf(element).dataset.phase).toBe('ready')
    })

    test('starts it, then shows the outcome with its name and folder', async () => {
      const { element, sent, view } = await mountView()
      await pick(element, SampleLinks.PAPER)
      view.folderChosen({ detail: { id: 'folder-papers', path: '/Papers' } })
      await settle()
      flagsOf(element)[0].click()
      await settle()

      await send(element)

      const [start] = sent().filter(event => event instanceof StartDownload)
      expect(start.toMessage().payload).toEqual({
        link: SampleLinks.PAPER,
        name: 'Attention Is All You Need',
        folderPath: '/Papers',
        folderForSite: true,
        folderAsDefault: false
      })
      expect(formOf(element).dataset.phase).toBe('started')
      expect(inside(element, 'new-download--download-outcome').textContent).toContain('/Papers')
    })

    test('is starting until Downloads.Start answers', async () => {
      const { element } = await mountView({ setUp: context => context.answer(StartDownload, () => new Promise(() => {})) })
      await pick(element, SampleLinks.PAPER)

      await send(element)

      expect(formOf(element).dataset.phase).toBe('starting')
    })

    test('NoAccount shows setting YoLeo up first', async () => {
      const { element } = await mountView({ setUp: context => context.answer(StartDownload, event => context.replyTo(event, NoAccount)) })
      await pick(element, SampleLinks.PAPER)

      await send(element)

      expect(inside(element, 'ui--blankslate')).not.toBeNull()
    })

    test('EventFailed goes back to ready, with the danger note', async () => {
      const { element } = await mountView({ setUp: context => context.answer(StartDownload, () => { throw new Error('no run') }) })
      await pick(element, SampleLinks.PAPER)

      await send(element)

      expect(formOf(element).dataset.phase).toBe('ready')
      expect(inside(formOf(element), 'ui--inline-message').dataset.variant).toBe('danger')
    })
  })

  describe('#followDownload', () => {
    test('asks the shell for the started download, in Downloads', async () => {
      const { element, navigations, context } = await mountView()
      await pick(element, SampleLinks.PAPER)
      await send(element)
      const started = await context.send.mock.results.at(-1).value

      buttonNamed(element, 'Follow it in YoLeo').click()

      expect(started).toBeInstanceOf(DownloadStarted)
      expect(navigations).toEqual([{ section: 'downloads', item: started.download.id }])
    })
  })

  describe('#openSetUp', () => {
    test('asks the shell for the set-up wizard', async () => {
      const { element, navigations } = await mountView({ seed: fixtures => { fixtures.account = null } })
      await pick(element, SampleLinks.PAPER)

      buttonNamed(element, 'Set up YoLeo').click()

      expect(navigations).toEqual([{ section: 'pairing' }])
    })
  })

  describe('#openConfigurations', () => {
    test('asks the shell for Configurations, and the link goes nowhere', async () => {
      const { element, navigations } = await mountView()
      await paste(element, SampleLinks.OVER_SIZE_LIMIT)
      const link = inside(formOf(element), 'ui--link')
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true })

      link.dispatchEvent(click)

      expect(click.defaultPrevented).toBe(true)
      expect(navigations).toEqual([{ section: 'configurations' }])
    })
  })

  describe('cloudState', () => {
    test.each([
      ['notConnected', true],
      ['noAccess', true],
      ['connected', false],
      ['checking', false]
    ])('%s: the form’s note shows: %s', async (cloudState, shows) => {
      const { element } = await mountView({ values: { cloudState } })

      await pick(element, SampleLinks.PAPER)

      expect(Boolean(inside(formOf(element), 'ui--inline-message'))).toBe(shows)
    })
  })
})
