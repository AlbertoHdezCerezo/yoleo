import { notImplemented } from './errors.js'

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

  /** @param {{ fileSystem: FileSystem }} attributes */
  constructor ({ fileSystem }) {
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
