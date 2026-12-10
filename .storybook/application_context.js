import { provideContext } from '../src/app/context/provided_context.js'
import { MockApplicationContext } from '../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../src/app/context/mock/mock_vault.js'
import { BaseModel } from '../src/lib/models/index.js'
import { ScriptedCalls } from '../src/app/managers/scripted_calls.js'

/** The page a story's views run in, unless its parameters say otherwise. */
const DEFAULT_SENDER = 'popup'

/**
 * What a story changes through `parameters.applicationContext`.
 *
 * @typedef {object} ApplicationContextParameters
 * @property {string} [sender] the page its views run in; `'popup'` unless given
 * @property {(fixtures: MockFixtures) => void | Promise<void>} [seed] changes what its vault is seeded with
 * @property {(context: MockApplicationContext) => void} [setUp] sets the context's answers, or plays a script
 * @property {() => Map<object, Function>} [calls] the page managers the story answers itself, each with what its `call`
 *   does
 */

/**
 * The Storybook loader that gives each story, before it renders, a vault of
 * its own seeded with the sample fixtures (what page managers read), a
 * `MockApplicationContext` (what a page sends the background and hears from
 * it) and the page managers it answers itself.
 *
 * @example
 * export const AccessLost = {
 *   parameters: {
 *     applicationContext: {
 *       seed: (fixtures) => { fixtures.account = MockFixtures.accessLostAccount() },
 *       setUp: (context) => context.answer(CheckConnectivity, (event) => context.replyTo(event, ConnectivityChecked, { state: 'noAccess' }))
 *     }
 *   }
 * }
 *
 * @param {{ parameters: { applicationContext?: ApplicationContextParameters } }} storyContext
 * @returns {Promise<{ applicationContext: MockApplicationContext, vault: MockVault, calls: ScriptedCalls }>} what the
 *   story finds in `loaded`
 */
export const loadApplicationContext = async ({ parameters }) => {
  const { sender = DEFAULT_SENDER, seed, setUp, calls } = parameters.applicationContext ?? {}
  const applicationContext = new MockApplicationContext({ sender })
  // the models' events go to the story's context, as they go to a page's: seeding publishes NoticeCreated
  BaseModel.usePublisher(applicationContext)
  const fixtures = MockFixtures.sample()
  await seed?.(fixtures)
  const vault = await MockVault.open({ fixtures })

  setUp?.(applicationContext)
  return { applicationContext, vault, calls: ScriptedCalls.replace(calls?.() ?? new Map()) }
}

/**
 * The Storybook `beforeEach` that cleans up after each story: it stops the
 * scripts its context still plays, gives the page managers their own `call`
 * back and deletes its vault.
 *
 * @param {{ loaded: { applicationContext: MockApplicationContext, vault: MockVault, calls: ScriptedCalls } }} storyContext
 * @returns {() => Promise<void>} what Storybook calls once the story is gone
 */
export const cleanUpApplicationContext = ({ loaded }) => async () => {
  loaded.applicationContext.stop()
  loaded.calls.restore()
  await loaded.vault.delete()
}

/**
 * The Storybook decorator that provides the story's context to an element
 * wrapped around it, so the views in it find it with `contextOf`, and two
 * stories on one docs page never share one.
 *
 * @param {() => Node} story renders the story
 * @param {{ loaded: { applicationContext: MockApplicationContext } }} storyContext
 * @returns {HTMLDivElement} the story, inside the element its context is provided to
 */
export const applicationContext = (story, { loaded }) => {
  const element = document.createElement('div')
  // Takes no box of its own, so a story's layout is the same with it as without it.
  element.style.display = 'contents'
  provideContext(element, loaded.applicationContext)
  element.append(story())
  return element
}
