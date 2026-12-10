/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { PairingSectionComponent } from '../../../../../../src/app/components/surfaces/manager/sections/pairing_section_component.js'
import { MockApplicationContext } from '../../../../../../src/app/context/mock/mock_application_context.js'
import { provideContext } from '../../../../../../src/app/context/provided_context.js'
import { ConnectManager } from '../../../../../../src/app/managers/account/connect_manager.js'
import { UnpairManager } from '../../../../../../src/app/managers/account/unpair_manager.js'
import { ListManager } from '../../../../../../src/app/managers/configurations/list_manager.js'
import { ShowManager } from '../../../../../../src/app/managers/profile/show_manager.js'
import { Account } from '../../../../../../src/app/models/account.js'
import { DownloadConfiguration } from '../../../../../../src/app/models/download_configuration.js'
import { AccountAlreadyConnectedError, NoAccountError } from '../../../../../../src/app/models/errors.js'
import { BaseApi } from '../../../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { ArgumentError } from '../../../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../../../support/components.js'

const SWITCH_SECTION = 'yo-surfaces--manager--sections--pairing-section:switch-section'

// Made-up values only: the cloud's id for the account is the user's (SE-5), and the section never shows it.
const CLOUD_ACCOUNT_ID = 'cloud-account-fixture'
const CONNECTED_AT = '2026-12-08T09:30:00.000Z'
const FOLDER_PATH = '/YoLeo'
const account = () => new Account({ id: 'account-fixture', cloudAccountId: CLOUD_ACCOUNT_ID, connectedAt: CONNECTED_AT })
const ACCOUNT_RECORD = { id: 'account-fixture', status: 'connected', connectedAt: CONNECTED_AT }
const CONFIGURATION_RECORD = new DownloadConfiguration({ kind: 'default', folderPath: FOLDER_PATH }).toObject()

// Stimulus reports value changes from a MutationObserver, and the managers resolve on the next ticks.
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const settle = () => Array.from({ length: 5 }).reduce(previous => previous.then(tick), Promise.resolve())

const headingOf = element => element.querySelector('h1')
const submitOf = element => element.querySelector('button[type="submit"]')
const bannerOf = element => element.querySelector('[data-component="ui--banner"]')
const disconnectOf = element => bannerOf(element)?.querySelector('button') ?? null
const timeOf = element => element.querySelector('time')
const linkTo = (element, href) => element.querySelector(`a[href="${href}"]`)

let context
let showAccount

const mountSection = async (args = {}) => {
  const mounted = await mount(PairingSectionComponent, { id: 'wizard', ...args })
  // what the section hands to Stimulus's error handler, kept rather than logged
  mounted.component.application.handleError = jest.fn()
  await settle()
  return mounted
}

beforeEach(() => {
  context = new MockApplicationContext({ sender: 'manager', replyDelayMs: 0 })
  provideContext(document.body, context)
  showAccount = jest.spyOn(ShowManager, 'call').mockResolvedValue(null)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('Surfaces.Manager.Sections.PairingSection', () => {
  describe('.render', () => {
    test('step 1 is the card, named by its h1, with the sign-in lines, the external links and Connect', async () => {
      const { element } = await mountSection()

      const card = element.querySelector('section[aria-labelledby="wizard-card-heading"]')
      expect(card).not.toBeNull()
      expect(headingOf(element).id).toBe('wizard-card-heading')
      expect(element.querySelectorAll('ol > li')).toHaveLength(2)
      expect(linkTo(element, 'https://my.remarkable.com').getAttribute('target')).toBe('_blank')
      expect(linkTo(element, 'https://my.remarkable.com/signup').getAttribute('target')).toBe('_blank')
      expect(submitOf(element)).not.toBeNull()
      expect(bannerOf(element)).toBeNull()
    })

    test('step 3 shows since when it is connected and where documents go, never the cloud\'s id', async () => {
      const { element } = await mountSection({ values: { step: 'done', account: ACCOUNT_RECORD, configuration: CONFIGURATION_RECORD } })

      expect(timeOf(element).getAttribute('datetime')).toBe(CONNECTED_AT)
      expect(element.querySelector('dl').textContent).toContain(FOLDER_PATH)
      expect(element.outerHTML).not.toContain(CLOUD_ACCOUNT_ID)
    })

    test('step 3 without a configuration leaves where documents go out', async () => {
      const { element } = await mountSection({ values: { step: 'done', account: ACCOUNT_RECORD } })

      expect(element.querySelectorAll('dl dt')).toHaveLength(1)
    })

    test('a step with the connection and no account raises an ArgumentError', async () => {
      expect(() => PairingSectionComponent.render({ values: { step: 'connected' } })).toThrow(ArgumentError)
    })
  })

  describe('#connect', () => {
    test('with an account in use, shows its banner, an alert with Disconnect', async () => {
      showAccount.mockResolvedValue(account())
      const { element, component } = await mountSection()

      expect(component.failureValue).toBe('inUse')
      expect(bannerOf(element).getAttribute('role')).toBe('alert')
      expect(disconnectOf(element)).not.toBeNull()
    })

    test('with none, shows no banner', async () => {
      const { element } = await mountSection()

      expect(bannerOf(element)).toBeNull()
    })
  })

  describe('#connectAccount', () => {
    test('connects with the page\'s context, busy while it waits', async () => {
      const connect = jest.spyOn(ConnectManager, 'call').mockReturnValue(new Promise(() => {}))
      const { element, component } = await mountSection()

      submitOf(element).click()
      await settle()

      expect(connect).toHaveBeenCalledWith(context)
      expect(component.connectingValue).toBe(true)
      expect(submitOf(element).getAttribute('aria-disabled')).toBe('true')
      expect(linkTo(element, 'https://my.remarkable.com/signup')).toBeNull()
    })

    test('once connected, shows step 2 with the connection, its heading focused, the cloud\'s id kept out', async () => {
      jest.spyOn(ConnectManager, 'call').mockResolvedValue(account())
      const { element, component } = await mountSection()

      submitOf(element).click()
      await settle()

      expect(component.stepValue).toBe('connected')
      expect(component.connectingValue).toBe(false)
      expect(timeOf(element).getAttribute('datetime')).toBe(CONNECTED_AT)
      expect(document.activeElement).toBe(headingOf(element))
      expect(element.outerHTML).not.toContain(CLOUD_ACCOUNT_ID)
    })

    test.each([
      ['nobody is signed in', new BaseApi.AccessLostError('Nobody is signed in', { reason: 'signed-out' }), 'signInFirst'],
      ['an account is in use', new AccountAlreadyConnectedError('An account is in use'), 'inUse'],
      ['reMarkable does not answer', new BaseApi.NetworkError('reMarkable did not answer'), 'unreachable']
    ])('when %s, stays on step 1 with its banner, an alert', async (_, error, failure) => {
      const connect = jest.spyOn(ConnectManager, 'call').mockRejectedValue(error)
      const { element, component } = await mountSection()

      submitOf(element).click()
      await settle()

      expect(component.stepValue).toBe('signIn')
      expect(component.failureValue).toBe(failure)
      expect(bannerOf(element).getAttribute('role')).toBe('alert')
      expect(component.application.handleError).not.toHaveBeenCalled()

      submitOf(element).click()
      await settle()
      expect(connect).toHaveBeenCalledTimes(2)
    })

    test('only an account in use offers Disconnect', async () => {
      jest.spyOn(ConnectManager, 'call').mockRejectedValue(new BaseApi.NetworkError('reMarkable did not answer'))
      const { element } = await mountSection()

      submitOf(element).click()
      await settle()

      expect(disconnectOf(element)).toBeNull()
    })

    test('any other error shows the failed banner, and goes to the application\'s handler', async () => {
      const error = new Error('Something broke')
      jest.spyOn(ConnectManager, 'call').mockRejectedValue(error)
      const { element, component } = await mountSection()

      submitOf(element).click()
      await settle()

      expect(component.failureValue).toBe('failed')
      expect(bannerOf(element)).not.toBeNull()
      expect(component.application.handleError).toHaveBeenCalledWith(error, expect.any(String), {})
    })

    test('a new press clears the last failure while it connects', async () => {
      jest.spyOn(ConnectManager, 'call').mockRejectedValueOnce(new BaseApi.NetworkError('reMarkable did not answer')).mockReturnValue(new Promise(() => {}))
      const { element } = await mountSection()
      submitOf(element).click()
      await settle()

      submitOf(element).click()
      await settle()

      expect(bannerOf(element)).toBeNull()
    })
  })

  describe('#unpairAccount', () => {
    test('unpairs the account in use with the page\'s context; the banner goes, and Connect takes the focus', async () => {
      showAccount.mockResolvedValue(account())
      const unpair = jest.spyOn(UnpairManager, 'call').mockResolvedValue(account())
      const { element, component } = await mountSection()

      disconnectOf(element).click()
      await settle()

      expect(unpair).toHaveBeenCalledWith(context)
      expect(component.failureValue).toBe('')
      expect(bannerOf(element)).toBeNull()
      expect(document.activeElement).toBe(submitOf(element))
    })

    test('loading while it disconnects', async () => {
      showAccount.mockResolvedValue(account())
      jest.spyOn(UnpairManager, 'call').mockReturnValue(new Promise(() => {}))
      const { element } = await mountSection()

      disconnectOf(element).click()
      await settle()

      expect(disconnectOf(element).getAttribute('aria-disabled')).toBe('true')
    })

    test('with no account in use any more, the banner goes too', async () => {
      showAccount.mockResolvedValue(account())
      jest.spyOn(UnpairManager, 'call').mockRejectedValue(new NoAccountError('No account is in use'))
      const { element, component } = await mountSection()

      disconnectOf(element).click()
      await settle()

      expect(bannerOf(element)).toBeNull()
      expect(component.application.handleError).not.toHaveBeenCalled()
    })

    test('any other error shows its banner, and goes to the application\'s handler', async () => {
      showAccount.mockResolvedValue(account())
      const error = new Error('Something broke')
      jest.spyOn(UnpairManager, 'call').mockRejectedValue(error)
      const { element, component } = await mountSection()

      disconnectOf(element).click()
      await settle()

      expect(component.failureValue).toBe('disconnectFailed')
      expect(bannerOf(element).getAttribute('role')).toBe('alert')
      expect(component.application.handleError).toHaveBeenCalledWith(error, expect.any(String), {})
    })

    test('Connect waits while it disconnects', async () => {
      showAccount.mockResolvedValue(account())
      jest.spyOn(UnpairManager, 'call').mockReturnValue(new Promise(() => {}))
      const connect = jest.spyOn(ConnectManager, 'call').mockResolvedValue(account())
      const { element } = await mountSection()
      disconnectOf(element).click()
      await settle()

      submitOf(element).click()
      await settle()

      expect(connect).not.toHaveBeenCalled()
    })
  })

  describe('#showDone', () => {
    test('shows step 3 with the default configuration\'s folder, its heading focused', async () => {
      const list = jest.spyOn(ListManager, 'call').mockResolvedValue([DownloadConfiguration.fromObject(CONFIGURATION_RECORD)])
      const { element, component } = await mountSection({ values: { step: 'connected', account: ACCOUNT_RECORD } })

      submitOf(element).click()
      await settle()

      expect(list).toHaveBeenCalled()
      expect(component.stepValue).toBe('done')
      expect(element.querySelector('dl').textContent).toContain(FOLDER_PATH)
      expect(document.activeElement).toBe(headingOf(element))
    })

    test('when the configurations can\'t be listed, shows step 3 without the folder, and the error goes to the handler', async () => {
      const error = new Error('The vault is closed')
      jest.spyOn(ListManager, 'call').mockRejectedValue(error)
      const { element, component } = await mountSection({ values: { step: 'connected', account: ACCOUNT_RECORD } })

      submitOf(element).click()
      await settle()

      expect(component.stepValue).toBe('done')
      expect(element.querySelectorAll('dl dt')).toHaveLength(1)
      expect(component.application.handleError).toHaveBeenCalledWith(error, expect.any(String), {})
    })
  })

  describe('#finish', () => {
    test('asks the layout for New download', async () => {
      const { element } = await mountSection({ values: { step: 'done', account: ACCOUNT_RECORD } })
      const switched = jest.fn()
      element.addEventListener(SWITCH_SECTION, switched)

      submitOf(element).click()

      expect(switched).toHaveBeenCalledWith(expect.objectContaining({ detail: { section: 'new-download' } }))
    })
  })

  describe('#changeFolder', () => {
    test('asks the layout for Configurations, the link not followed', async () => {
      const { element } = await mountSection({ values: { step: 'done', account: ACCOUNT_RECORD } })
      const switched = jest.fn()
      element.addEventListener(SWITCH_SECTION, switched)
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true })

      linkTo(element, '?section=configurations').dispatchEvent(click)

      expect(switched).toHaveBeenCalledWith(expect.objectContaining({ detail: { section: 'configurations' } }))
      expect(click.defaultPrevented).toBe(true)
    })

    test('a click with a modifier key is left to the browser', async () => {
      const { element } = await mountSection({ values: { step: 'done', account: ACCOUNT_RECORD } })
      const switched = jest.fn()
      element.addEventListener(SWITCH_SECTION, switched)
      const click = new window.MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })
      // jsdom would follow it
      element.addEventListener('click', event => event.preventDefault())

      linkTo(element, '?section=configurations').dispatchEvent(click)

      expect(switched).not.toHaveBeenCalled()
    })
  })
})
