/**
 * @jest-environment jsdom
 */
import { Account } from '../../../../src/app/models/account.js'
import { AccountCardComponent } from '../../../../src/app/components/profile/account_card_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const CONNECTED_AT = '2026-12-08T09:30:00.000Z'
// Made-up values only: the cloud's id for the account is the user's (SE-5).
const account = (overrides = {}) => new Account({
  id: 'account-fixture',
  cloudAccountId: 'cloud-account-fixture',
  status: 'connected',
  connectedAt: CONNECTED_AT,
  ...overrides
})
const accessLost = () => account({ status: 'accessLost', accessLostAt: '2026-12-09T08:00:00.000Z', accessLostReason: 'signed-out' })

const cardOf = element => element.querySelector('section[data-controller~="yo-ui--card"]')
const buttonOf = element => element.querySelector('[data-controller~="yo-ui--button"]')
const bannerOf = element => element.querySelector('[data-controller~="yo-ui--banner"]')

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('Profile.AccountCard', () => {
  describe('.render', () => {
    test('a connected account: a section named by its h2, with since when it is connected and its status', async () => {
      const { element } = await mount(AccountCardComponent, { props: { account: account() } })

      const card = cardOf(element)
      const heading = card.querySelector('h2')
      expect(card.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(card.querySelectorAll('dl dt')).toHaveLength(2)
      expect(card.querySelector('dl time').getAttribute('datetime')).toBe(CONNECTED_AT)
      expect(bannerOf(element)).toBeNull()
    })

    test('the link to manage it opens my.remarkable.com in a new tab, and says so', async () => {
      const { element } = await mount(AccountCardComponent, { props: { account: account() } })

      const link = element.querySelector('a[data-controller~="yo-ui--link"]')
      expect(new URL(link.href).hostname).toBe('my.remarkable.com')
      expect(link.target).toBe('_blank')
      expect(link.getAttribute('data-yo-ui--link-external-hint-value')).not.toBe('')
    })

    test('a connected account and one whose access was lost show different statuses and buttons', async () => {
      const { element: connected } = await mount(AccountCardComponent, { props: { account: account() } })
      const { element: lost } = await mount(AccountCardComponent, { props: { account: accessLost() } })

      expect(lost.querySelectorAll('dd')[1].textContent).not.toBe(connected.querySelectorAll('dd')[1].textContent)
      expect(buttonOf(lost).textContent).not.toBe(buttonOf(connected).textContent)
    })

    test('an account whose access was lost shows an attention Banner (PA-5)', async () => {
      const { element } = await mount(AccountCardComponent, { props: { account: accessLost() } })

      expect(bannerOf(element).getAttribute('data-variant')).toBe('attention')
      expect(bannerOf(element).querySelector('h3')).not.toBeNull()
    })

    test('the unpairing button is danger, and loading while unpairing', async () => {
      const { element: resting } = await mount(AccountCardComponent, { props: { account: account() } })
      const { element: unpairing } = await mount(AccountCardComponent, { unpairing: true, props: { account: account() } })

      expect(buttonOf(resting).getAttribute('data-variant')).toBe('danger')
      expect(buttonOf(resting).getAttribute('aria-disabled')).toBeNull()
      expect(buttonOf(unpairing).getAttribute('data-loading')).toBe('true')
      expect(buttonOf(unpairing).getAttribute('aria-disabled')).toBe('true')
    })

    test('while loading: a busy card of Skeleton lines, with no details and no button', async () => {
      const { element } = await mount(AccountCardComponent, { loading: true })

      expect(cardOf(element).getAttribute('aria-busy')).toBe('true')
      expect(element.querySelectorAll('[data-controller~="yo-ui--skeleton"]').length).toBeGreaterThan(0)
      expect(element.querySelector('dl')).toBeNull()
      expect(buttonOf(element)).toBeNull()
    })

    test('shows nothing that identifies the account (SE-5)', async () => {
      const { element } = await mount(AccountCardComponent, { props: { account: account() } })

      expect(element.outerHTML).not.toContain('cloud-account-fixture')
      expect(element.outerHTML).not.toContain('account-fixture')
    })

    test('once loaded, it needs an account in use', () => {
      expect(errorFrom(() => AccountCardComponent.render({}))).toBeInstanceOf(ArgumentError)
      expect(errorFrom(() => AccountCardComponent.render({ props: { account: account({ status: 'disconnected' }) } }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('#requestUnpair', () => {
    test('pressing the button dispatches unpair for the caller to confirm', async () => {
      const { element } = await mount(AccountCardComponent, { props: { account: account() } })
      const unpaired = []
      element.addEventListener('yo-profile--account-card:unpair', event => unpaired.push(event))

      buttonOf(element).click()

      expect(unpaired).toHaveLength(1)
    })
  })
})
