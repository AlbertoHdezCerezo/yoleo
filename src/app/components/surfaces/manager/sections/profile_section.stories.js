import { html } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../../../.storybook/showcase.js'
import { MockFixtures } from '../../../../context/mock/mock_fixtures.js'
import { UnpairManager } from '../../../../managers/account/unpair_manager.js'
import { ShowManager } from '../../../../managers/profile/show_manager.js'
import { PersistenceError } from '../../../../../lib/models/errors.js'
import { answering, page, VERSION } from '../../layout_stories.js'
import { LayoutComponent } from '../layout_component.js'
import { ProfileSectionComponent } from './profile_section_component.js'

export default { title: 'Surfaces/Manager/Sections/ProfileSection', parameters: { layout: 'fullscreen' } }

const IDENTIFIER = 'yo-surfaces--manager--sections--profile-section'

/**
 * The section in a box the size of the Manager's main, which holds the Toast as ManagerPage's column does.
 *
 * @param {unknown} content the section
 * @returns {import('lit-html').TemplateResult}
 */
const box = content => html`
  <div class="tw:relative tw:w-[min(1120px,calc(100vw-3rem))] tw:h-[480px] tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">
    ${content}
  </div>`

const profile = () => box(ProfileSectionComponent.render({}))

// The profile reads the story's vault, seeded with the sample connected account; these change or answer it.
const MANAGER = { sender: 'manager' }
const ACCESS_LOST = { ...MANAGER, seed: (fixtures) => { fixtures.account = MockFixtures.accessLostAccount() } }
const NO_ACCOUNT = { ...MANAGER, seed: (fixtures) => { fixtures.account = null } }
const never = () => new Promise(() => {})
const showing = (call, options = MANAGER) => ({ ...options, calls: () => new Map([[ShowManager, call]]) })
const unpairing = (call, options = MANAGER) => ({ ...options, calls: () => new Map([[UnpairManager, call]]) })
const failing = async () => { throw new PersistenceError('The story’s vault is not read') }

// Several sections on one canvas repeat what is once per page: the card's region and its name.
const SEVERAL_SECTIONS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

/**
 * A state of the profile, in its own story: the section with its context's answers.
 *
 * @param {object} options
 * @param {string} options.name
 * @param {string} options.description
 * @param {object} [options.applicationContext] the story's `parameters.applicationContext`
 * @param {Function} [options.play]
 * @returns {object} the story
 */
const state = ({ name, description, applicationContext = MANAGER, play }) => ({
  name,
  parameters: { applicationContext },
  render: () => showcase(section({ title: name, description }, profile())),
  ...(play && { play })
})

/** @returns {Promise<HTMLElement>} the section's element, once it shows the state named */
const shown = (canvasElement, expected) => waitFor(() => {
  const element = canvasElement.querySelector(`[data-controller~="${IDENTIFIER}"]`)
  expect(element.getAttribute(`data-${IDENTIFIER}-state-value`)).toBe(expected)
  return element
})

/** Presses the card's Disconnect or Remove connection, and waits for the question. */
const askToUnpair = async ({ canvasElement }, status = 'connected') => {
  const element = await shown(canvasElement, status)
  await userEvent.click(element.querySelector('[data-controller~="yo-profile--account-card"] [data-controller~="yo-ui--button"]'))
  await waitFor(() => expect(element.querySelector('dialog').open).toBe(true))
  return element
}

/** Asks, then answers the question with its danger button. */
const confirmUnpairing = async (storyContext) => {
  const element = await askToUnpair(storyContext)
  await userEvent.click(element.querySelector('dialog [data-variant="danger"]'))
  return element
}

export const Overview = {
  parameters: {
    ...SEVERAL_SECTIONS,
    applicationContext: {
      ...MANAGER,
      // each section reads once, in document order: light connected, light none, dark connected, dark none
      calls: () => {
        const answers = [MockFixtures.connectedAccount(), null, MockFixtures.connectedAccount(), null]
        return new Map([[ShowManager, async () => answers.shift()]])
      }
    }
  },
  render: () => showcase(section({
    title: 'Profile',
    description: 'The Manager’s profile, behind the avatar: the reMarkable account YoLeo is connected to, since when ' +
      'and in which state, with the link to manage it and the button that disconnects it. With no account, it ' +
      'offers to connect.'
  }, appearances(() => column(example('Connected', profile()), example('No account', profile())))))
}

export const Playground = {
  ...playground(ProfileSectionComponent, {
    // the section sets these itself from the account it reads
    argTypes: { state: { control: false }, account: { control: false } },
    frame: component => box(component)
  }),
  parameters: { applicationContext: MANAGER }
}

export const InTheApp = {
  name: 'In the app',
  parameters: { applicationContext: answering(async () => 'connected', MANAGER) },
  render: () => showcase(section({
    title: 'In the app',
    description: 'The profile in the Manager, under the top bar, as the avatar opens it.'
  }, page(LayoutComponent.render({ values: { section: 'profile', version: VERSION } }), 'manager')))
}

export const Pending = state({
  name: 'Pending',
  description: 'While the account is read, the card shows Skeleton lines and is busy. This read never answers.',
  applicationContext: showing(never)
})

export const Connected = state({
  name: 'Connected',
  description: 'Since when YoLeo is connected, its status, the link to manage connected apps at my.remarkable.com ' +
    '(PA-2), and Disconnect (PA-4).'
})

export const AccessLost = state({
  name: 'Access lost',
  description: 'reMarkable withdrew YoLeo’s access: the card says so in an attention banner (PA-5), and its button ' +
    'removes the connection, so another can be made (PA-6).',
  applicationContext: ACCESS_LOST
})

export const NoAccount = state({
  name: 'No account',
  description: 'No account is connected: Connect opens the set-up wizard (UC1).',
  applicationContext: NO_ACCOUNT
})

export const Failed = state({
  name: 'Failed',
  description: 'The account couldn’t be read: a danger blank slate, and Try again reads it again.',
  applicationContext: showing(failing)
})

export const ConfirmDisconnect = state({
  name: 'Confirm disconnect',
  description: 'Disconnect asks first, and says what is kept (UC2 step 1, US-3). Keep it connected changes nothing.',
  play: askToUnpair
})

export const ConfirmRemove = state({
  name: 'Confirm remove',
  description: 'For an account whose access was lost, the question is about removing the connection (UC4).',
  applicationContext: ACCESS_LOST,
  play: storyContext => askToUnpair(storyContext, 'accessLost')
})

export const Disconnecting = state({
  name: 'Disconnecting',
  description: 'Once confirmed, Disconnect shows it is working until the account is unpaired. This one never ends.',
  applicationContext: unpairing(never),
  play: async (storyContext) => {
    const element = await confirmUnpairing(storyContext)
    await waitFor(() => expect(element.querySelector('[data-loading="true"]')).not.toBeNull())
  }
})

export const Disconnected = state({
  name: 'Disconnected',
  description: 'Unpaired: the profile shows that no account is connected, a success toast says so (UC2 step 4), and ' +
    'the focus moves to Connect.',
  play: async ({ canvasElement, ...storyContext }) => {
    await confirmUnpairing({ canvasElement, ...storyContext })
    // the vault's write is done once it shows: the story's cleanup deletes it
    await shown(canvasElement, 'noAccount')
  }
})

export const DisconnectFailed = state({
  name: 'Disconnect failed',
  description: 'Disconnecting failed: a danger toast says so, and the connection stays shown.',
  applicationContext: unpairing(failing),
  play: async (storyContext) => {
    const element = await confirmUnpairing(storyContext)
    await waitFor(() => expect(element.querySelector('[data-controller~="yo-ui--toast"]').dataset.variant).toBe('danger'))
  }
})
