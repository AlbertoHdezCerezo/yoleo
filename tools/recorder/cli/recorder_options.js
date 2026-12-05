import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { SCENARIOS } from '../../../test/support/remarkable_cloud/scenarios/index.js'

/**
 * Where the recorder's browser keeps its profile, and so the reMarkable
 * login: outside the repository, so no cookie ever sits in it.
 */
const DEFAULT_PROFILE = join(homedir(), '.yoleo', 'recorder-profile')

/** What `npm run record:cloud -- --help` prints. */
export const USAGE = `Records YoLeo's scenarios against the reMarkable cloud, into test/fixtures/remarkable_cloud/recordings/.

  npm run record:cloud [-- options]

  --only <a,b>         only these scenarios; without it, every scenario is
                       recorded again and the recordings folder is emptied first
  --list               list the scenarios, and record nothing
  --headed             show the browser while recording
  --non-interactive    never ask to sign in: stop when the reMarkable login is over
  --profile <folder>   the browser profile that keeps the login (${DEFAULT_PROFILE})
  --help               this text

The first run, and any run after the login is over (three days after its last
use), opens Chrome on reMarkable's sign-in: sign in there as you usually do
(Google included), then press Enter in the terminal, and the recording goes on
without a window. The first account signed in becomes the one
recordings are made on (tools/recorder/account.local.json).`

/** Raised when the command line names an option or a scenario the recorder does not know. */
export class RecorderOptionsError extends Error {
  /** @param {string} message */
  constructor (message) {
    super(message)
    this.name = 'RecorderOptionsError'
  }
}

/**
 * What `npm run record:cloud` was asked to do, from its command line.
 *
 * @example
 * const options = RecorderOptions.fromArgs(['--only', 'rename,move', '--headed'])
 * options.scenarioNames   // ['rename', 'move']
 */
export class RecorderOptions {
  /** @type {string[]} */
  #scenarioNames
  #headed
  #interactive
  #profile
  #refreshingAll
  #listing
  #helping

  /**
   * @param {object} options
   * @param {string[]} options.scenarioNames the scenarios to record, in the order SCENARIOS lists them
   * @param {boolean} options.refreshingAll whether every scenario is recorded again (no `--only`)
   * @param {boolean} options.headed
   * @param {boolean} options.interactive whether a sign-in may be asked for
   * @param {string} options.profile the browser profile's folder
   * @param {boolean} options.listing
   * @param {boolean} options.helping
   */
  constructor ({ scenarioNames, refreshingAll, headed, interactive, profile, listing, helping }) {
    this.#scenarioNames = scenarioNames
    this.#refreshingAll = refreshingAll
    this.#headed = headed
    this.#interactive = interactive
    this.#profile = profile
    this.#listing = listing
    this.#helping = helping
  }

  /**
   * @param {string[]} args the command line, after the script's name
   * @returns {RecorderOptions}
   * @throws {RecorderOptionsError} on an unknown option, or a scenario that does not exist
   */
  static fromArgs (args) {
    const { values } = RecorderOptions.#parse(args)
    const known = SCENARIOS.map(({ name }) => name)
    const asked = values.only?.split(',').map((name) => name.trim()).filter(Boolean) ?? known
    RecorderOptions.#validateScenariosExist(asked, known)

    return new RecorderOptions({
      scenarioNames: known.filter((name) => asked.includes(name)),
      refreshingAll: values.only === undefined,
      headed: values.headed,
      interactive: !values['non-interactive'],
      profile: values.profile,
      listing: values.list,
      helping: values.help
    })
  }

  /** @type {string[]} the scenarios to record, in the order SCENARIOS lists them */
  get scenarioNames () {
    return [...this.#scenarioNames]
  }

  /**
   * Whether every scenario is recorded again (no `--only`): the recordings
   * folder is then emptied first, so every request is refreshed and no
   * recording outlives its scenario.
   *
   * @type {boolean}
   */
  get refreshingAll () {
    return this.#refreshingAll
  }

  /** @type {boolean} whether the browser is shown while recording */
  get headed () {
    return this.#headed
  }

  /** @type {boolean} whether a sign-in may be asked for; false stops instead */
  get interactive () {
    return this.#interactive
  }

  /** @type {string} the folder of the browser profile that keeps the login */
  get profile () {
    return this.#profile
  }

  /** @type {boolean} whether only the scenarios' names are wanted */
  get listing () {
    return this.#listing
  }

  /** @type {boolean} whether only the usage is wanted */
  get helping () {
    return this.#helping
  }

  static #parse (args) {
    try {
      return parseArgs({
        args,
        options: {
          only: { type: 'string' },
          list: { type: 'boolean', default: false },
          headed: { type: 'boolean', default: false },
          'non-interactive': { type: 'boolean', default: false },
          profile: { type: 'string', default: DEFAULT_PROFILE },
          help: { type: 'boolean', default: false }
        }
      })
    } catch (error) {
      throw new RecorderOptionsError(error.message)
    }
  }

  static #validateScenariosExist (asked, known) {
    const unknown = asked.filter((name) => !known.includes(name))
    if (unknown.length > 0) throw new RecorderOptionsError(`no scenario named ${unknown.join(', ')}: see --list`)
  }
}
