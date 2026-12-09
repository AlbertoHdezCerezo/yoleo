import { provideContext } from '../src/app/context/provided_context.js'
import { MockApplicationContext } from '../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../src/app/context/mock/mock_vault.js'
import { StorageError } from '../src/lib/storage/errors.js'

/** The page a story's views run in, unless its parameters say otherwise. */
const DEFAULT_SENDER = 'popup'

/** @type {Map<object, Function>} each page manager whose `call` a story replaced → its own `call` */
const ownCalls = new Map()

/**
 * The page managers a story answers itself, in place of the browser's tabs
 * or the reMarkable cloud, which Storybook has not (`Pages.Scan`,
 * `Folders.List`): their `call` is replaced while the story shows, as the
 * specs replace it with `jest.spyOn`. Page managers that read the vault
 * need none.
 */
class StoryCalls {
  /** @type {Map<object, Function>} */
  #calls

  /**
   * Replaces each manager's `call` with the story's.
   *
   * @param {Map<object, Function>} calls page manager → what its `call` does in the story
   * @returns {StoryCalls}
   */
  static replace (calls) {
    calls.forEach((call, Manager) => {
      if (!ownCalls.has(Manager)) ownCalls.set(Manager, Manager.call)
      Manager.call = call
    })
    return new StoryCalls(calls)
  }

  /** @param {Map<object, Function>} calls the ones `replace` set */
  constructor (calls) {
    this.#calls = calls
  }

  /** Gives each manager its own `call` back, unless a story loaded since replaced it again. */
  restore () {
    this.#calls.forEach((call, Manager) => {
      if (Manager.call === call) Manager.call = ownCalls.get(Manager)
    })
  }
}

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
 * `MockApplicationContext` (what background managers are triggered through)
 * and the page managers it answers itself.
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
 * @returns {Promise<{ applicationContext: MockApplicationContext, vault: MockVault, calls: StoryCalls }>} what the
 *   story finds in `loaded`
 */
export const loadApplicationContext = async ({ parameters }) => {
  const { sender = DEFAULT_SENDER, seed, setUp, calls } = parameters.applicationContext ?? {}
  const fixtures = MockFixtures.sample()
  await seed?.(fixtures)
  const vault = await MockVault.open({ fixtures })

  const applicationContext = new MockApplicationContext({ sender })
  setUp?.(applicationContext)
  return { applicationContext, vault, calls: StoryCalls.replace(calls?.() ?? new Map()) }
}

/**
 * The Storybook `beforeEach` that cleans up after each story: it stops the
 * scripts its context still plays, gives the page managers their own `call`
 * back and deletes its vault.
 *
 * @param {{ loaded: { applicationContext: MockApplicationContext, vault: MockVault, calls: StoryCalls } }} storyContext
 * @returns {() => Promise<void>} what Storybook calls once the story is gone
 */
export const cleanUpApplicationContext = ({ loaded }) => async () => {
  loaded.applicationContext.stop()
  loaded.calls.restore()
  try {
    await loaded.vault.delete()
  } catch (error) {
    // The vault's name is the story's alone: the delete can only be blocked by its own connection, closing once the
    // story's last reads finish, and the browser deletes it then. Another story never finds it either way.
    if (!(error instanceof StorageError)) throw error
  }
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
