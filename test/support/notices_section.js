import { jest } from '@jest/globals'
import { deserialize, serialize } from 'node:v8'
import { Application } from '@hotwired/stimulus'
import { IDBFactory } from 'fake-indexeddb'
import { render } from 'lit-html'
import { NoticesSectionComponent as ManagerNoticesSection } from '../../src/app/components/surfaces/manager/sections/notices_section_component.js'
import { NoticesSectionComponent as PopupNoticesSection } from '../../src/app/components/surfaces/popup/sections/notices_section_component.js'
import { NoticesSectionComponent as SidePanelNoticesSection } from '../../src/app/components/surfaces/side_panel/sections/notices_section_component.js'
import { MockApplicationContext } from '../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../src/app/context/mock/mock_vault.js'
import { provideContext } from '../../src/app/context/provided_context.js'
import { Notice } from '../../src/app/models/notice.js'
import { BaseModel } from '../../src/lib/models/index.js'
import { register } from '../../src/lib/ui_framework/registry.js'
import { stubDialogMethods } from './dialog.js'
import { restorePopoverMethods, stubPopoverMethods } from './popover.js'
import { FakeResizeObserver } from './resize_observer.js'
import * as Components from '../../src/app/components/index.js'

// jsdom has no structuredClone, which the mock context and fake-indexeddb copy values with
globalThis.structuredClone ??= value => deserialize(serialize(value))

beforeAll(() => {
  stubDialogMethods()
  window.ResizeObserver = FakeResizeObserver
})
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)

/** Each surface's Notices section. */
export const SECTIONS = Object.freeze({ popup: PopupNoticesSection, sidePanel: SidePanelNoticesSection, manager: ManagerNoticesSection })

// The sample notices' kinds, newest first: the first four unread
export const KINDS = ['failed', 'onYourRemarkable', 'downloadsWaiting', 'connection', 'nearing50Days', 'accessWithdrawn']
export const UNREAD_KINDS = KINDS.slice(0, 4)

// The vault's reads and writes, and the renders after them: more ticks than any action takes.
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
export const settle = () => Array.from({ length: 30 }).reduce(previous => previous.then(tick), Promise.resolve())

/** @type {Array<{ application: Application, container: HTMLElement, context: MockApplicationContext, vault: MockVault }>} */
const mounted = []

/**
 * Mounts a surface's Notices section under an element its context is
 * provided to, as a page does, on a vault of its own seeded with the sample
 * fixtures.
 *
 * @param {object} [options]
 * @param {string} [options.surface] `popup`, `sidePanel` or `manager`
 * @param {object} [options.values] the section's values
 * @param {string} [options.open] the kind of the sample notice open from the start
 * @param {(fixtures: MockFixtures) => void} [options.seed] changes the fixtures before they are saved
 * @returns {Promise<{ element: HTMLElement, section: import('../../src/app/components/notices/base_notices_section.js').BaseNoticesSection, context: MockApplicationContext, noticeOf: (kind: string) => object, idsOf: (kinds: string[]) => string[], valueOf: (name: string) => string|null }>}
 */
export const mountSection = async ({ surface = 'popup', values = {}, open = null, seed = () => {} } = {}) => {
  const Section = SECTIONS[surface]
  const context = new MockApplicationContext({ sender: surface, replyDelayMs: 0 })
  // the models' events go to the page's context: saving the sample notices publishes NoticeCreated
  BaseModel.usePublisher(context)
  const fixtures = MockFixtures.sample()
  seed(fixtures)
  const vault = await MockVault.open({ fixtures, indexedDB: new IDBFactory() })
  const noticeOf = kind => fixtures.notices.find(notice => notice.kind === kind)
  const idsOf = kinds => kinds.map(kind => noticeOf(kind).id)

  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  mounted.push({ application, container, context, vault })
  register(application, Components)
  const item = open ? { item: noticeOf(open).id } : {}
  render(Section.render({ values: { ...values, ...item } }), container)
  await application.start()
  await settle()

  const element = container.firstElementChild
  return {
    element,
    section: application.getControllerForElementAndIdentifier(element, Section.identifier),
    context,
    noticeOf,
    idsOf,
    // a value as its data attribute holds it, e.g. valueOf('notices')
    valueOf: name => element.getAttribute(`data-${Section.identifier}-${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}-value`)
  }
}

afterEach(async () => {
  jest.restoreAllMocks()
  await Promise.all(mounted.splice(0).map(async ({ application, container, context, vault }) => {
    context.stop()
    application.stop()
    container.remove()
    await vault.delete()
  }))
  BaseModel.usePublisher(null)
})

export const inside = (element, component) => element.querySelector(`[data-component="${component}"]`)
export const allInside = (element, component) => [...element.querySelectorAll(`[data-component="${component}"]`)]
export const timelineOf = element => element.querySelector('ol[aria-label="Notices"]')
export const entriesOf = element => [...element.querySelectorAll('li[data-notice-id]')]
export const entryIdsOf = element => entriesOf(element).map(entry => entry.dataset.noticeId)
export const entryOf = (element, id) => element.querySelector(`li[data-notice-id="${id}"]`)
export const titleButtonOf = entry => entry.querySelector('button:has([id$="-title"])')
export const unreadIdsOf = element => entriesOf(element).filter(entry => entry.dataset.unread === 'true').map(entry => entry.dataset.noticeId)
export const dayHeadingsOf = element => [...timelineOf(element).querySelectorAll('h2')].map(heading => heading.textContent.trim())
export const detailOf = element => inside(element, 'notices--notice-detail')
export const headerOf = element => inside(element, 'layout--section-header')
export const toastOf = element => inside(element, 'ui--toast')
export const headingOf = element => headerOf(element).querySelector('h1')
export const storedReadOf = async id => (await Notice.find(id)).read
export const storedIds = async () => (await Notice.newestFirst()).map(({ id }) => id)
export const quietErrors = () => jest.spyOn(console, 'error').mockImplementation(() => {})
export const newNotice = (overrides = {}) => ({ id: 'notice-spec-new', kind: 'connection', title: 'A new one', message: 'It is new.', at: new Date().toISOString(), read: false, ...overrides })

export const openNotice = async (element, id) => {
  titleButtonOf(entryOf(element, id)).click()
  await settle()
}

export const pickFilter = async (element, data) => {
  const selector = Object.entries(data).map(([key, value]) => `[data-${key}="${value}"]`).join('')
  inside(element, 'ui--search-filter-bar').querySelector(`[data-component="ui--menu-item"]${selector}`).click()
  await settle()
}

export const search = async (element, query) => {
  const field = element.querySelector('input[type="search"]')
  field.value = query
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await settle()
}
