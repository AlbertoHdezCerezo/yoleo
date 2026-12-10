/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { deserialize, serialize } from 'node:v8'
import * as Components from '../../../../../../src/app/components/index.js'
import { ProfileSectionComponent } from '../../../../../../src/app/components/surfaces/manager/sections/profile_section_component.js'
import { MockApplicationContext } from '../../../../../../src/app/context/mock/mock_application_context.js'
import { provideContext } from '../../../../../../src/app/context/provided_context.js'
import { UnpairManager } from '../../../../../../src/app/managers/account/unpair_manager.js'
import { ShowManager } from '../../../../../../src/app/managers/profile/show_manager.js'
import { Account } from '../../../../../../src/app/models/account.js'
import { NoAccountError } from '../../../../../../src/app/models/errors.js'
import { PersistenceError } from '../../../../../../src/lib/models/errors.js'
import { register } from '../../../../../../src/lib/ui_framework/registry.js'
import { stubDialogMethods } from '../../../../../support/dialog.js'

// jsdom has no structuredClone, which the mock context copies a broadcast with
globalThis.structuredClone ??= value => deserialize(serialize(value))

const IDENTIFIER = 'yo-surfaces--manager--sections--profile-section'

// Made-up values only: the cloud's id for the account is the user's (SE-5).
const account = (overrides = {}) => new Account({
  id: 'account-fixture',
  cloudAccountId: 'cloud-account-fixture',
  status: 'connected',
  connectedAt: '2026-12-08T09:30:00.000Z',
  ...overrides
})
const accessLost = () => account({ status: 'accessLost', accessLostAt: '2026-12-09T08:00:00.000Z', accessLostReason: 'signed-out' })

/** Lets Stimulus report value changes, and the managers resolve. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

/** @type {{ application: Application, container: HTMLElement }[]} */
const mounted = []

/**
 * The profile section, with its page's context, as the Manager's layout renders it.
 *
 * @returns {Promise<object>} its element, live component, context, the errors handed to Stimulus, and its switchSection events
 */
const mountSection = async () => {
  const context = new MockApplicationContext({ sender: 'manager', replyDelayMs: 0 })
  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  const errors = []
  application.handleError = (error) => errors.push(error)
  mounted.push({ application, container })
  register(application, Components)
  const switches = []
  container.addEventListener(`${IDENTIFIER}:switch-section`, event => switches.push(event.detail))
  render(ProfileSectionComponent.render({ values: { cloudState: 'connected' } }), container)
  await application.start()
  await settle()
  const element = container.firstElementChild
  // the layout renders the section again with the cloud's new state
  const renderWith = cloudState => render(ProfileSectionComponent.render({ values: { cloudState } }), container)
  return { element, component: application.getControllerForElementAndIdentifier(element, IDENTIFIER), context, errors, switches, renderWith }
}

const stateOf = element => element.getAttribute(`data-${IDENTIFIER}-state-value`)
const cardOf = element => element.querySelector('[data-controller~="yo-profile--account-card"]')
const blankslateOf = element => element.querySelector('[data-controller~="yo-ui--blankslate"]')
const dialogOf = element => element.querySelector('dialog')
const toastOf = element => element.querySelector('[data-controller~="yo-ui--toast"]')
const cardButtonOf = element => cardOf(element).querySelector('button[data-controller~="yo-ui--button"]')
const dialogButtonOf = (element, variant) => dialogOf(element).querySelector(`button[data-variant="${variant}"]`)

let show
let unpair

beforeAll(() => {
  register(new Application(), Components)
  stubDialogMethods()
})

beforeEach(() => {
  show = jest.spyOn(ShowManager, 'call').mockResolvedValue(account())
  unpair = jest.spyOn(UnpairManager, 'call').mockImplementation(async () => account({ status: 'disconnected' }))
})

afterEach(() => {
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  jest.restoreAllMocks()
})

describe('Surfaces.Manager.Sections.ProfileSection', () => {
  describe('.render', () => {
    test('draws a Manager Section whose header is the page\'s only h1', async () => {
      const { element } = await mountSection()

      expect(element.querySelector('[data-controller~="yo-layout--section"]').getAttribute('data-surface')).toBe('manager')
      expect(element.querySelectorAll('h1')).toHaveLength(1)
    })
  })

  describe('#connect', () => {
    test('is pending at once, with a busy card, until the account is read', async () => {
      let answer
      show.mockReturnValue(new Promise(resolve => { answer = resolve }))
      const { element } = await mountSection()

      expect(stateOf(element)).toBe('pending')
      expect(cardOf(element).querySelector('[aria-busy="true"]')).not.toBeNull()

      answer(account())
      await settle()

      expect(stateOf(element)).toBe('connected')
    })

    test('a connected account: its card, with its details and Disconnect', async () => {
      const { element } = await mountSection()

      expect(show).toHaveBeenCalledTimes(1)
      expect(stateOf(element)).toBe('connected')
      expect(cardOf(element).querySelector('dl')).not.toBeNull()
      expect(cardOf(element).querySelector('[data-controller~="yo-ui--banner"]')).toBeNull()
    })

    test('an account whose access was lost: its card, with the attention Banner', async () => {
      show.mockResolvedValue(accessLost())
      const { element } = await mountSection()

      expect(stateOf(element)).toBe('accessLost')
      expect(cardOf(element).querySelector('[data-controller~="yo-ui--banner"]')).not.toBeNull()
    })

    test('no account: a Blankslate offering to connect', async () => {
      show.mockResolvedValue(null)
      const { element } = await mountSection()

      expect(stateOf(element)).toBe('noAccount')
      expect(cardOf(element)).toBeNull()
      expect(blankslateOf(element).getAttribute('data-variant')).toBe('default')
    })

    test('the account can\'t be read: a danger Blankslate, and the error goes to Stimulus', async () => {
      show.mockRejectedValue(new PersistenceError('The vault could not be opened'))
      const { element, errors } = await mountSection()

      expect(stateOf(element)).toBe('failed')
      expect(blankslateOf(element).getAttribute('data-variant')).toBe('danger')
      expect(errors[0]).toBeInstanceOf(PersistenceError)
    })
  })

  describe('#cloudStateValueChanged', () => {
    test('a new cloud state reads the account again: the layout\'s check found the access lost (PA-5)', async () => {
      const { element, renderWith } = await mountSection()
      show.mockResolvedValue(accessLost())

      renderWith('noAccess')
      await settle()

      expect(show).toHaveBeenCalledTimes(2)
      expect(stateOf(element)).toBe('accessLost')
    })

    test('while the layout checks, nothing is read', async () => {
      const { renderWith } = await mountSection()

      renderWith('checking')
      await settle()

      expect(show).toHaveBeenCalledTimes(1)
    })
  })

  describe('#show', () => {
    test('the failed state\'s Try again reads the account again', async () => {
      show.mockRejectedValueOnce(new PersistenceError('The vault could not be opened'))
      const { element } = await mountSection()

      blankslateOf(element).querySelector('button').click()
      await settle()

      expect(show).toHaveBeenCalledTimes(2)
      expect(stateOf(element)).toBe('connected')
    })
  })

  describe('#confirmUnpair', () => {
    test('the card\'s button asks first, worded for the account\'s status', async () => {
      const { element: connected } = await mountSection()
      show.mockResolvedValue(accessLost())
      const { element: lost } = await mountSection()

      cardButtonOf(connected).click()
      cardButtonOf(lost).click()
      await settle()

      expect(dialogOf(connected).open).toBe(true)
      expect(dialogOf(lost).open).toBe(true)
      expect(dialogOf(lost).querySelector('h2').textContent).not.toBe(dialogOf(connected).querySelector('h2').textContent)
      expect(unpair).not.toHaveBeenCalled()
    })
  })

  describe('#stateValueChanged', () => {
    test('puts the question away when the account is no longer in use', async () => {
      const { element, renderWith } = await mountSection()
      cardButtonOf(element).click()
      await settle()
      show.mockResolvedValue(null)

      renderWith('noAccess')
      await settle()

      expect(stateOf(element)).toBe('noAccount')
      expect(dialogOf(element).open).toBe(false)
    })
  })

  describe('#keepConnected', () => {
    test('closes the question, and nothing changes (UC2\'s "does not confirm")', async () => {
      const { element } = await mountSection()
      cardButtonOf(element).click()
      await settle()

      dialogButtonOf(element, 'default').click()
      await settle()

      expect(dialogOf(element).open).toBe(false)
      expect(unpair).not.toHaveBeenCalled()
      expect(stateOf(element)).toBe('connected')
    })
  })

  describe('#unpairAccount', () => {
    const confirm = async (element) => {
      cardButtonOf(element).click()
      await settle()
      dialogButtonOf(element, 'danger').click()
      await settle()
    }

    test('unpairs through the page\'s context, then shows no account, a success Toast and focuses Connect', async () => {
      const { element, context } = await mountSection()

      await confirm(element)

      expect(unpair).toHaveBeenCalledWith(context)
      expect(stateOf(element)).toBe('noAccount')
      expect(toastOf(element).getAttribute('data-variant')).toBe('success')
      expect(document.activeElement).toBe(blankslateOf(element).querySelector('button'))
    })

    test('removes a connection whose access was lost the same way, with its own Toast', async () => {
      const { element: connected } = await mountSection()
      await confirm(connected)
      show.mockResolvedValue(accessLost())
      const { element: lost } = await mountSection()

      await confirm(lost)

      expect(unpair).toHaveBeenCalledTimes(2)
      expect(stateOf(lost)).toBe('noAccount')
      expect(toastOf(lost).getAttribute('data-yo-ui--toast-message-value'))
        .not.toBe(toastOf(connected).getAttribute('data-yo-ui--toast-message-value'))
    })

    test('the card\'s button is loading while it waits', async () => {
      let answer
      unpair.mockReturnValue(new Promise(resolve => { answer = resolve }))
      const { element } = await mountSection()

      await confirm(element)

      expect(cardButtonOf(element).getAttribute('data-loading')).toBe('true')
      answer(account({ status: 'disconnected' }))
      await settle()
      expect(stateOf(element)).toBe('noAccount')
    })

    test('NoAccount: there was none left, so it shows no account', async () => {
      unpair.mockRejectedValue(new NoAccountError('No account is in use'))
      const { element, errors } = await mountSection()

      await confirm(element)

      expect(stateOf(element)).toBe('noAccount')
      expect(errors).toEqual([])
    })

    test('a failure keeps the connection shown, says so in a danger Toast, and goes to Stimulus', async () => {
      unpair.mockRejectedValue(new PersistenceError('The vault could not be written'))
      const { element, errors } = await mountSection()

      await confirm(element)

      expect(stateOf(element)).toBe('connected')
      expect(cardButtonOf(element).getAttribute('data-loading')).toBe('false')
      expect(toastOf(element).getAttribute('data-variant')).toBe('danger')
      expect(errors[0]).toBeInstanceOf(PersistenceError)
    })
  })

  describe('#pair', () => {
    test('Connect switches to the set-up wizard (UC1)', async () => {
      show.mockResolvedValue(null)
      const { element, switches } = await mountSection()

      blankslateOf(element).querySelector('button').click()

      expect(switches).toEqual([{ section: 'pairing' }])
    })
  })

  describe('#clearToast', () => {
    test('forgets the Toast\'s message once it leaves', async () => {
      const { element, component } = await mountSection()
      component.toastMessageValue = 'Shown'
      await settle()

      component.clearToast()
      await settle()

      expect(toastOf(element).getAttribute('data-yo-ui--toast-message-value')).toBe('')
    })
  })
})
