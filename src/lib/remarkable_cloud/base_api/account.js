import { ArgumentError, notImplemented } from './errors.js'

/** @typedef {import('./file_system.js').FileSystem} FileSystem */

/**
 * A reMarkable account YoLeo is connected to, whichever API reached it: the
 * way into its library. Each API connects in its own way (`WebApi.connect`,
 * later `InternalApi.pair`) and returns its own Account.
 *
 * Like every class of an API, it is named `<Namespace>.<Class>` explicitly, so
 * the name survives minification: an API's Account sets
 * `static name = 'WebApi.Account'`.
 *
 * @example
 * const account = await WebApi.connect({ logger })
 * await account.checkConnectivity()
 * const folder = await account.fileSystem.findFolderByPath('/Books')
 */
export class Account {
  static name = 'BaseApi.Account'

  /**
   * @param {object} attributes
   * @param {string} attributes.id the account's stable id, the same across
   *   reconnections (PA-7), never empty
   * @param {string} attributes.email its e-mail address, to show which account
   *   YoLeo uses (PA-2), never empty; never logged (SE-5)
   * @param {FileSystem} attributes.fileSystem its library
   * @throws {ArgumentError} when the id or the e-mail address is empty
   */
  constructor ({ id, email, fileSystem }) {
    if (!id) throw new ArgumentError('an account needs a non-empty id')
    if (!email) throw new ArgumentError(`account ${id} needs a non-empty e-mail address`)

    /** @type {string} */
    this.id = id
    /** @type {string} */
    this.email = email
    /** @type {FileSystem} the account's library */
    this.fileSystem = fileSystem
  }

  /**
   * Checks that YoLeo can still reach the account.
   *
   * @returns {Promise<void>}
   * @throws {import('./errors.js').NetworkError} when the cloud cannot be reached
   * @throws {import('./errors.js').AccessLostError} when YoLeo cannot reach the account any more
   */
  async checkConnectivity () {
    throw notImplemented(this, 'checkConnectivity()')
  }
}
