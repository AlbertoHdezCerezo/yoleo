/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'
import { deserialize, serialize } from 'node:v8'
import { contextOf } from '../../src/app/context/provided_context.js'
import { ConnectivityCheckManager } from '../../src/app/managers/cloud/connectivity_check_manager.js'
import { ShowManager } from '../../src/app/managers/profile/show_manager.js'
import { Account } from '../../src/app/models/account.js'
import { MessageClient } from '../../src/lib/messaging/index.js'
import { startPage } from '../../src/page/start_page.js'
import { FakeBrowser } from '../support/browser/fake_runtime.js'
import { restorePopoverMethods, stubPopoverMethods } from '../support/popover.js'

// jsdom has no structuredClone, which fake-indexeddb copies records with
globalThis.structuredClone ??= value => deserialize(serialize(value))

const VERSION = '1.2.3-fixture'

/** Lets Stimulus connect what was rendered, and the cloud check resolve. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

// The side panel's runtime, with the manifest's version.
const aBrowser = () => {
  const runtime = new FakeBrowser().page('sidebar/index.html')
  runtime.getManifest = () => ({ version: VERSION })
  return { runtime }
}

let body

beforeEach(() => {
  stubPopoverMethods()
  jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
  jest.spyOn(ShowManager, 'call').mockResolvedValue({ id: 'account-fixture' })
  body = document.createElement('div')
  document.body.append(body)
})

afterEach(() => {
  window.history.replaceState(null, '', window.location.pathname)
  body.remove()
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('startPage', () => {
  test('provides a MessageClient with the page\'s sender to the body, which the layout finds when it connects', async () => {
    startPage({ surface: 'sidePanel', sender: 'sidePanel', browser: aBrowser(), indexedDB: new IDBFactory(), body })
    await settle()

    expect(contextOf(body)).toBeInstanceOf(MessageClient)
    expect(contextOf(body).sender).toBe('sidePanel')
    // the layout connected: it found the context and checked the cloud
    expect(ConnectivityCheckManager.call).toHaveBeenCalled()
  })

  test('renders the layout on the surface, at the address\'s section and item, with the manifest\'s version', async () => {
    window.history.replaceState(null, '', '#documents/d12')
    startPage({ surface: 'sidePanel', sender: 'sidePanel', browser: aBrowser(), indexedDB: new IDBFactory(), body })
    await settle()
    const layout = body.querySelector('[data-controller="yo-layout--app-layout"]')

    expect(layout.dataset.surface).toBe('sidePanel')
    expect(body.querySelector('main h1').textContent.trim()).toBe('Documents')
    expect(layout.getAttribute('data-yo-layout--app-layout-current-item-id-value')).toBe('d12')
    expect(body.querySelector('footer').textContent).toContain(VERSION)
  })

  test('opens the vault its page managers read', async () => {
    startPage({ surface: 'popup', sender: 'popup', browser: aBrowser(), indexedDB: new IDBFactory(), body })

    expect(await Account.current()).toBeNull()
  })
})
