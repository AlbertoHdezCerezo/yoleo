import { playground } from '../../../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../../../.storybook/showcase.js'
import { MockFixtures } from '../../../../context/mock/mock_fixtures.js'
import { CloudStatusChanged, CONNECTED } from '../../../../events/cloud/cloud_status_changed.js'
import { ConnectManager } from '../../../../managers/account/connect_manager.js'
import { Account } from '../../../../models/account.js'
import { BaseApi } from '../../../../../lib/remarkable_cloud/base_api/base_api.js'
import { html } from '../../../../../lib/ui_framework/index.js'
import { PairingSectionComponent } from './pairing_section_component.js'

export default { title: 'Surfaces/Manager/Sections/PairingSection', parameters: { layout: 'fullscreen' } }

// A Manager tab shows one wizard at a time: the stories put a light and a dark one, or several states, on one
// canvas, so the cards' regions repeat their names.
const SEVERAL_CARDS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

// The board's 520px, never wider than the canvas; in appearances(), light and dark sit side by side from md up, so
// each is also capped to half the window.
const CARD_WIDTH = 'tw:w-130 tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]'

/**
 * `Account.Connect` asks the reMarkable cloud who is signed in, which a story can't, so each story answers it
 * (`calls`, .storybook/application_context.js); the rest of it, and `Account.Unpair` and `Profile.Show`, run on the
 * story's vault.
 */

/** Made-up: the cloud's id for the account is the user's (SE-5). */
const CLOUD_ACCOUNT_ID = 'cloud-account-fixture'

/** How long the cloud takes to answer Connect in the stories, so its loading state shows. */
const ANSWER_AFTER_MS = 1500

/**
 * Leaves the story's vault without an account: the wizard opens at rest.
 *
 * @param {MockFixtures} fixtures
 */
const withoutAnAccount = (fixtures) => { fixtures.account = null }

/**
 * `Account.Connect` with the cloud answered by the story: after a while, the account is recorded in the story's
 * vault, as the manager records it (an account in use refuses it, PA-3), and the other pages are told the cloud is
 * connected. With `error`, the cloud's answer is that error.
 *
 * @param {object} [options]
 * @param {Error | null} [options.error] what the cloud answers instead: an `AccessLostError`, a `NetworkError`, …
 * @returns {() => Map<object, Function>} the story's `parameters.applicationContext.calls`
 */
const connectAnswering = ({ error = null } = {}) => () => new Map([[ConnectManager, async (context) => {
  await new Promise(resolve => setTimeout(resolve, ANSWER_AFTER_MS))
  if (error !== null) throw error

  const account = await Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })
  await context.publish(new CloudStatusChanged({ state: CONNECTED }, { sender: context.sender }))
  return account
}]])

/** No account in the vault, and Connect answered after a while: the wizard as a new user finds it. */
const NEW_USER = { applicationContext: { sender: 'manager', seed: withoutAnAccount, calls: connectAnswering() } }

// What the section keeps of the account and the default configuration, for the steps drawn as they are.
const ACCOUNT = { id: 'account-fixture', status: 'connected', connectedAt: '2026-12-08T15:42:00.000Z' }
const CONFIGURATION = { kind: 'default', folderPath: '/YoLeo' }

/**
 * @param {object} [values] the section's values
 * @returns {import('lit-html').TemplateResult} the wizard at the board's width
 */
const wizard = (values = {}) => html`<div class=${CARD_WIDTH}>${PairingSectionComponent.render({ values })}</div>`

const signIn = (values = {}) => wizard(values)
const connected = () => wizard({ step: 'connected', account: ACCOUNT })
const done = ({ configuration = CONFIGURATION } = {}) => wizard({ step: 'done', account: ACCOUNT, configuration })

export const Overview = {
  parameters: { ...SEVERAL_CARDS, ...NEW_USER },
  render: () => showcase(section({
    title: 'Pairing section',
    description: 'The Manager’s set-up wizard: three steps that connect YoLeo to the reMarkable account signed in at ' +
      'my.remarkable.com in this browser, each in a SetupWizardCard.'
  }, appearances(() => column(
    example('Step 1 · Sign in (PairP3)', signIn()),
    example('Step 3 · Done (PairS6)', done())))))
}

export const Playground = {
  ...playground(PairingSectionComponent, {
    args: { account: ACCOUNT, configuration: CONFIGURATION },
    frame: component => html`<div class=${CARD_WIDTH}>${component}</div>`
  }),
  parameters: NEW_USER
}

export const Walkthrough = {
  parameters: NEW_USER,
  render: () => showcase(section({
    title: 'Walkthrough',
    description: 'The wizard against the story’s vault: Connect waits for the cloud, then shows step 2; Continue lists ' +
      'the configurations and shows step 3. Each new step’s heading takes the focus.'
  }, example('From step 1', signIn())))
}

export const SignIn = {
  name: 'Step 1 · Sign in',
  parameters: { ...SEVERAL_CARDS, ...NEW_USER },
  render: () => showcase(section({
    title: 'Step 1 · Sign in',
    description: 'At rest, while connecting, and after each of Connect’s failures: the intro stays, and the danger ' +
      'banner under the lines is announced as an alert. Only an account in use offers Disconnect.'
  }, appearances(() => column(
    example('At rest (PairP3)', signIn()),
    example('Connecting · Connect loading, the link hidden (PairS1)', signIn({ connecting: true })),
    example('You’re not signed in', signIn({ failure: 'signInFirst' })),
    example('YoLeo is already connected', signIn({ failure: 'inUse' })),
    example('YoLeo is already connected · disconnecting', signIn({ failure: 'inUse', disconnecting: true })),
    example('reMarkable can’t be reached (PairS3)', signIn({ failure: 'unreachable' })),
    example('Couldn’t connect', signIn({ failure: 'failed' })),
    example('Couldn’t disconnect', signIn({ failure: 'disconnectFailed' }))))))
}

/**
 * A story where Connect gets the cloud's answer, or the vault's refusal, from step 1 at rest.
 *
 * @param {object} options
 * @param {string} options.name
 * @param {string} options.description
 * @param {object} options.applicationContext the story's context parameters
 * @returns {object}
 */
const connectStory = ({ name, description, applicationContext }) => ({
  name,
  parameters: { applicationContext: { sender: 'manager', ...applicationContext } },
  render: () => showcase(section({ title: name, description }, example('Select Connect', signIn())))
})

export const NotSignedIn = connectStory({
  name: 'Connect · not signed in',
  description: 'Nobody is signed in at my.remarkable.com in this browser: the cloud answers AccessLostError.',
  applicationContext: { seed: withoutAnAccount, calls: connectAnswering({ error: new BaseApi.AccessLostError('Nobody is signed in', { reason: 'signed-out' }) }) }
})

export const Unreachable = connectStory({
  name: 'Connect · reMarkable can’t be reached',
  description: 'reMarkable doesn’t answer: NetworkError (F1, PairS3).',
  applicationContext: { seed: withoutAnAccount, calls: connectAnswering({ error: new BaseApi.NetworkError('reMarkable did not answer') }) }
})

export const Failed = connectStory({
  name: 'Connect · something else went wrong',
  description: 'An error YoLeo can’t tell the user what to do about: the failed banner, and the error goes to the handler.',
  applicationContext: { seed: withoutAnAccount, calls: connectAnswering({ error: new Error('Something went wrong in YoLeo') }) }
})

export const AccountInUse = connectStory({
  name: 'An account in use',
  description: 'The vault has an account whose access was lost (PA-6): its banner shows when the wizard opens. ' +
    'Disconnect clears it (Account.Unpair, on the story’s vault), and Connect then connects.',
  applicationContext: { seed: (fixtures) => { fixtures.account = MockFixtures.accessLostAccount() }, calls: connectAnswering() }
})

export const Connected = {
  name: 'Step 2 · Connected',
  parameters: { ...SEVERAL_CARDS, ...NEW_USER },
  render: () => showcase(section({
    title: 'Step 2 · Connected',
    description: 'The connection made, and since when (PA-2): the green panel, and Continue (PairS4, no password line).'
  }, appearances(() => connected())))
}

export const Done = {
  name: 'Step 3 · Done',
  parameters: { ...SEVERAL_CARDS, ...NEW_USER },
  render: () => showcase(section({
    title: 'Step 3 · Done',
    description: 'The connection again, where documents go (CO-1), how to send one, and the ways out (PairS6). When ' +
      'the configurations can’t be listed, the folder is left out.'
  }, appearances(() => column(
    example('Done (PairS6)', done()),
    example('Done · the configurations couldn’t be listed', done({ configuration: {} }))))))
}
