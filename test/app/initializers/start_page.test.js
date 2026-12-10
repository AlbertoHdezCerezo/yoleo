/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'
import { deserialize, serialize } from 'node:v8'
import { Surfaces } from '../../../src/app/components/index.js'
import { contextOf } from '../../../src/app/context/provided_context.js'
import { ConnectivityCheckManager } from '../../../src/app/managers/cloud/connectivity_check_manager.js'
import { ShowManager } from '../../../src/app/managers/profile/show_manager.js'
import { Account } from '../../../src/app/models/account.js'
import { Notice } from '../../../src/app/models/notice.js'
import { startPage } from '../../../src/app/initializers/start_page.js'
import { DEFAULT_LANGUAGE, I18n } from '../../../src/lib/i18n/index.js'
import { MessageClient } from '../../../src/lib/messaging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'

// jsdom has no structuredClone, which fake-indexeddb copies records with
globalThis.structuredClone ??= value => deserialize(serialize(value))

const VERSION = '1.2.3-fixture'

/** Lets Stimulus connect what was rendered, and the cloud check resolve. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

// A page's runtime, with the manifest's version.
const aBrowser = (page) => {
  const runtime = new FakeBrowser().page(page)
  runtime.getManifest = () => ({ version: VERSION })
  return { runtime }
}

const layoutOf = body => body.firstElementChild

let body

beforeEach(() => {
  stubPopoverMethods()
  jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
  jest.spyOn(ShowManager, 'call').mockResolvedValue({ id: 'account-fixture' })
  body = document.createElement('div')
  document.body.append(body)
})

afterEach(() => {
  I18n.use(DEFAULT_LANGUAGE)
  body.remove()
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('startPage', () => {
  test('provides a MessageClient with the page\'s sender to the body, which the layout finds when it connects', async () => {
    startPage({ Layout: Surfaces.SidePanel.Layout, sender: 'sidePanel', browser: aBrowser('sidebar/index.html'), indexedDB: new IDBFactory(), body, address: '' })
    await settle()

    expect(contextOf(body)).toBeInstanceOf(MessageClient)
    expect(contextOf(body).sender).toBe('sidePanel')
    // the layout connected: it found the context and checked the cloud
    expect(ConnectivityCheckManager.call).toHaveBeenCalled()
  })

  test('renders the surface\'s layout on New download, with the manifest\'s version', async () => {
    startPage({ Layout: Surfaces.Popup.Layout, sender: 'popup', browser: aBrowser('action/index.html'), indexedDB: new IDBFactory(), body, address: '' })
    await settle()

    expect(layoutOf(body).dataset.controller).toBe(Surfaces.Popup.Layout.identifier)
    expect(body.querySelector('main h1').textContent.trim()).toBe('New download')
    expect(body.querySelector('footer').textContent).toContain(VERSION)
  })

  test('opens the layout at the section and the item the address names', async () => {
    startPage({ Layout: Surfaces.Manager.Layout, sender: 'manager', browser: aBrowser('options/index.html'), indexedDB: new IDBFactory(), body, address: '?section=documents&item=d12' })
    await settle()

    expect(body.querySelector('main h1').textContent.trim()).toBe('Documents')
    expect(layoutOf(body).getAttribute(`data-${Surfaces.Manager.Layout.identifier}-item-value`)).toBe('d12')
  })

  test('an address naming a section the surface doesn\'t show opens New download', async () => {
    startPage({ Layout: Surfaces.Popup.Layout, sender: 'popup', browser: aBrowser('action/index.html'), indexedDB: new IDBFactory(), body, address: '?section=pairing' })
    await settle()

    expect(body.querySelector('main h1').textContent.trim()).toBe('New download')
  })

  test('makes the first of the user\'s languages YoLeo speaks the page\'s, which the layout follows', async () => {
    startPage({ Layout: Surfaces.Popup.Layout, sender: 'popup', browser: aBrowser('action/index.html'), indexedDB: new IDBFactory(), body, address: '', languages: ['pt-BR', 'es-ES', 'en-US'] })
    await settle()

    expect(I18n.language).toBe('es')
    expect(layoutOf(body).getAttribute(`data-${Surfaces.Popup.Layout.identifier}-language-value`)).toBe('es')
  })

  test('opens the database its page managers read', async () => {
    startPage({ Layout: Surfaces.Popup.Layout, sender: 'popup', browser: aBrowser('action/index.html'), indexedDB: new IDBFactory(), body, address: '' })

    expect(await Account.current()).toBeNull()
  })

  test('the models publish their events through the page\'s MessageClient', async () => {
    startPage({ Layout: Surfaces.Popup.Layout, sender: 'popup', browser: aBrowser('action/index.html'), indexedDB: new IDBFactory(), body, address: '' })
    const publish = jest.spyOn(contextOf(body), 'publish').mockResolvedValue()

    await new Notice({ kind: 'failed', title: 'A download failed', message: 'It could not be read.', at: '2026-12-09T10:00:00.000Z' }).save()

    expect(publish).toHaveBeenCalledWith(expect.any(Notice.Events.NoticeCreated))
  })
})
