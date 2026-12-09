/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { Account } from '../../../src/app/models/account.js'
import { DownloadConfiguration } from '../../../src/app/models/download_configuration.js'
import { DescriptionListController } from '../../../src/components/common/description_list_controller.js'
import { SetupWizardCardController } from '../../../src/components/pairing/setup_wizard_card_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const STEPS = { values: { current: 1, total: 3, title: 'Step 1 of 3 · Sign in' } }
const HEADING = 'Connect YoLeo to your reMarkable'
const DESCRIPTION = 'YoLeo sends documents to your tablet through your reMarkable account.'
const SIGN_IN = html`<ol><li>Sign in at my.remarkable.com.</li><li>Come back here and select Connect.</li></ol>`
const BANNER = { variant: 'danger', slots: { heading: 'Couldn’t reach reMarkable', description: 'Check your internet connection.' } }
const SECONDARY = { attributes: { href: '#sign-up' }, slots: { default: 'I don’t have a reMarkable account' } }
const PRIMARY = { values: { loadingAnnouncement: 'Connecting to your reMarkable account' }, slots: { default: 'Connect' } }
const CONNECTION = { slots: { items: [{ slots: { term: 'Connected', default: '8 December 2026' } }] } }
const CONNECTION_TITLE = 'Connected to your reMarkable account'

const SLOTS = { steps: STEPS, heading: HEADING, primaryAction: PRIMARY }
const EVERY_SLOT = { ...SLOTS, description: DESCRIPTION, connection: CONNECTION, default: SIGN_IN, banner: BANNER, secondaryAction: SECONDARY }
const card = (slots = {}, options = {}) => ({ id: 'wizard', values: { connectionTitle: CONNECTION_TITLE }, ...options, slots: { ...SLOTS, ...slots } })

// Made-up values only: the cloud's id for the account is the user's (SE-5).
const CLOUD_ACCOUNT_ID = 'cloud-account-fixture'
const CONNECTED_AT = '2026-12-08T09:30:00.000Z'
const account = (overrides = {}) => new Account({
  id: 'account-fixture',
  cloudAccountId: CLOUD_ACCOUNT_ID,
  connectedAt: CONNECTED_AT,
  ...overrides
})
const configuration = new DownloadConfiguration({ kind: 'default', folderPath: '/YoLeo' })
const WORDS = { connected: 'Connected', folder: 'Documents go to' }
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const componentOf = (element, name) => element.querySelector(`[data-component="${name}"]`)
const cardOf = element => componentOf(element, 'common--card')
const headingOf = element => element.querySelector('h1')
const panelOf = element => element.querySelector('#wizard-connection-title')?.closest('section')
const bannerOf = element => componentOf(element, 'common--banner')
const linkOf = element => componentOf(element, 'common--link')
const submitOf = element => element.querySelector('button[type="submit"]')
const textOf = element => element.textContent.replace(/\s+/g, ' ').trim()

// The view that shows the card, as the wizard will: it connects on proceed.
const proceeded = []
class WizardView extends BaseComponent {
  static {
    this.identifier = 'yo-test--wizard-view'
    this.prop('busy')
  }

  static template () {
    return html`${SetupWizardCardController.render({
      id: 'wizard',
      busy: this.busy,
      slots: { ...SLOTS, secondaryAction: SECONDARY },
      actions: { proceed: this.boundMethodToChildComponent('connectAccount') }
    })}`
  }

  connectAccount (event) {
    proceeded.push(event)
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
/**
 * @param {{ busy?: boolean }} [props]
 * @returns {Promise<HTMLFormElement>} the card's form
 */
const mountView = async ({ busy = false } = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(WizardView.identifier, WizardView)
  render(WizardView.render({ props: { busy } }), container)
  await application.start()
  return container.querySelector('form')
}

describe('SetupWizardCard', () => {
  // render() outside mount() needs the identifiers registration gives
  beforeAll(() => register(new Application(), Components))

  afterEach(() => {
    proceeded.length = 0
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
  })

  describe('.render', () => {
    test('renders a 520px form holding a spacious Card, a section named by its h1', async () => {
      const { element } = await mount(SetupWizardCardController, card())
      const section = cardOf(element)

      expect(element.localName).toBe('form')
      expect(element.dataset.component).toBe('pairing--setup-wizard-card')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:w-full', 'tw:max-w-130']))
      expect(section.parentElement).toBe(element)
      expect(section.localName).toBe('section')
      expect(section.dataset.padding).toBe('spacious')
      expect(section.getAttribute('aria-labelledby')).toBe('wizard-heading')
      expect(headingOf(element).id).toBe('wizard-heading')
      expect(textOf(headingOf(element))).toBe(HEADING)
    })

    test('the heading is a medium Heading the view can move focus to', async () => {
      const { element } = await mount(SetupWizardCardController, card())
      const heading = headingOf(element)

      expect(heading.dataset.component).toBe('common--heading')
      expect(heading.dataset.size).toBe('medium')
      expect(heading.getAttribute('tabindex')).toBe('-1')
    })

    test('places SetupSteps above the parts, and the parts in order: heading, description, panel, content, banner', async () => {
      const { element } = await mount(SetupWizardCardController, card(EVERY_SLOT))
      const body = headingOf(element).parentElement
      const [steps, parts] = body.parentElement.children

      expect(steps.dataset.component).toBe('pairing--setup-steps')
      expect(parts).toBe(body)
      expect([...body.children].map(part => part.dataset.component ?? part.localName))
        .toEqual(['common--heading', 'common--text', 'section', 'ol', 'common--banner'])
    })

    test('leaves out each optional part that isn\'t given', async () => {
      const { element } = await mount(SetupWizardCardController, card())

      expect([...headingOf(element).parentElement.children]).toEqual([headingOf(element)])
      expect(linkOf(element)).toBeNull()
    })

    test('the description is a muted paragraph', async () => {
      const { element } = await mount(SetupWizardCardController, card({ description: DESCRIPTION }))
      const description = headingOf(element).nextElementSibling

      expect(description.localName).toBe('p')
      expect(description.dataset.tone).toBe('muted')
      expect(textOf(description)).toBe(DESCRIPTION)
    })

    test('the connection is a green section named by its title, with a decorative badge and the details in columns', async () => {
      const { element } = await mount(SetupWizardCardController, card({ connection: CONNECTION }))
      const panel = panelOf(element)
      const title = element.querySelector('#wizard-connection-title')
      const badge = title.previousElementSibling
      const list = componentOf(panel, 'common--description-list')

      expect(panel.getAttribute('aria-labelledby')).toBe('wizard-connection-title')
      expect([...panel.classList]).toEqual(expect.arrayContaining(['tw:border-success']))
      expect(textOf(title)).toBe(CONNECTION_TITLE)
      expect(title.dataset.tone).toBe('success')
      expect(badge.getAttribute('aria-hidden')).toBe('true')
      expect(badge.querySelector('svg').dataset.component).toBe('common--icon')
      expect(list.dataset.layout).toBe('columns')
      expect(textOf(list)).toContain('Connected')
    })

    test('the banner is announced: a danger one is an alert', async () => {
      const { element } = await mount(SetupWizardCardController, card({ banner: BANNER }))

      expect(bannerOf(element).getAttribute('role')).toBe('alert')
    })

    test('the footer puts the muted link, in the interface font, at its start and the primary submit button at its end', async () => {
      const { element } = await mount(SetupWizardCardController, card({ secondaryAction: SECONDARY }))
      const [text, button] = linkOf(element).parentElement.parentElement.children

      expect(text.firstElementChild).toBe(linkOf(element))
      expect(linkOf(element).dataset.variant).toBe('muted')
      expect(text.dataset.font).toBe('ui')
      expect(text.dataset.size).toBe('medium')
      expect(text.classList.contains('tw:me-auto')).toBe(true)
      expect(button).toBe(submitOf(element))
      expect(button.dataset.variant).toBe('primary')
      expect(button.dataset.loading).toBe('false')
    })

    test('without a link, the primary action sits alone in the footer', async () => {
      const { element } = await mount(SetupWizardCardController, card())

      expect([...submitOf(element).parentElement.children]).toEqual([submitOf(element)])
    })

    test('busy makes the primary action loading and hides the link', async () => {
      const { element } = await mount(SetupWizardCardController, card({ secondaryAction: SECONDARY }, { busy: true }))

      expect(submitOf(element).dataset.loading).toBe('true')
      expect(submitOf(element).getAttribute('aria-disabled')).toBe('true')
      expect(linkOf(element)).toBeNull()
    })

    test.each([
      ['steps', { steps: null }],
      ['heading', { heading: null }],
      ['primary action', { primaryAction: null }]
    ])('without its %s, it is refused', (_, slots) => {
      const error = errorFrom(() => SetupWizardCardController.render(card(slots)))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-pairing--setup-wizard-card')
    })

    test('a connection without its title is refused (connectionNeedsATitle)', () => {
      const error = errorFrom(() => SetupWizardCardController.render(card({ connection: CONNECTION }, { values: {} })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-pairing--setup-wizard-card')
    })
  })

  describe('#proceed', () => {
    test('pressing the primary action runs proceed without the page navigating', async () => {
      const form = await mountView()
      submitOf(form).click()

      expect(proceeded).toHaveLength(1)
      expect(proceeded[0].type).toBe('submit')
      expect(proceeded[0].defaultPrevented).toBe(true)
    })

    test('while busy, neither the loading button nor a submit runs the caller\'s proceed again', async () => {
      const form = await mountView({ busy: true })
      submitOf(form).click()
      form.requestSubmit()
      await nextTick()

      expect(proceeded).toHaveLength(0)
    })
  })

  describe('.connectionFor', () => {
    test('gives the date it was connected, formatted, in a time element', async () => {
      const { element } = await mount(DescriptionListController, SetupWizardCardController.connectionFor(account(), { words: WORDS, dateFormat: DATE_FORMAT }))
      const [row] = element.children
      const time = row.querySelector('dd time')

      expect(element.children).toHaveLength(1)
      expect(textOf(row.querySelector('dt'))).toBe('Connected')
      expect(time.getAttribute('datetime')).toBe(CONNECTED_AT)
      expect(textOf(time)).toBe(DATE_FORMAT.format(new Date(CONNECTED_AT)))
    })

    test('adds where documents go when the default configuration is given', async () => {
      const options = SetupWizardCardController.connectionFor(account(), { words: WORDS, dateFormat: DATE_FORMAT, configuration })
      const { element } = await mount(DescriptionListController, options)
      const [, folder] = element.children

      expect(element.children).toHaveLength(2)
      expect(textOf(folder.querySelector('dt'))).toBe('Documents go to')
      expect(textOf(folder.querySelector('dd'))).toBe('/YoLeo')
    })

    test('shows nothing else about the account, never its cloud id (SE-5)', async () => {
      const { element } = await mount(SetupWizardCardController, card({
        connection: SetupWizardCardController.connectionFor(account(), { words: WORDS, dateFormat: DATE_FORMAT, configuration })
      }))

      expect(element.outerHTML).not.toContain(CLOUD_ACCOUNT_ID)
    })

    test.each(['accessLost', 'disconnected'])('an account %s raises an ArgumentError naming it by its id', status => {
      const error = errorFrom(() => SetupWizardCardController.connectionFor(account({ status }), { words: WORDS, dateFormat: DATE_FORMAT }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.accountId).toBe('account-fixture')
      expect(error.message).not.toContain(CLOUD_ACCOUNT_ID)
    })
  })
})
