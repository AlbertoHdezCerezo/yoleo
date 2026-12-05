import { BaseApi } from '../base_api/base_api.js'
import { AccessLostError, ANOTHER_ACCOUNT } from './errors.js'
import { FileSystem } from './file_system.js'
import { LOG_CONTEXT } from '../log_context.js'
import * as Operations from './graphql/operations/index.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */

// The web app asks for one item of the `files` list with the generation; none is read (SH-6).
const GENERATION_INPUT = { limit: 1 }
// The first folder (or none): enough to read a listing as `listFolders` does.
const FIRST_FOLDER_INPUT = { limit: 1, offset: 0 }
// `User`, `LibraryGeneration` and `Folders`.
const CONNECTIVITY_READS = 3

/**
 * The reMarkable account signed in to the web app in this browser, reached
 * through the web app's API. `WebApi.connect` returns it.
 *
 * @example
 * const account = await WebApi.connect({ logger })
 * account.id                        // the user's `sub`: the same account across reconnections (PA-7)
 * account.email                     // to show which account YoLeo uses (PA-2); never logged (SE-5)
 * await account.checkConnectivity()
 */
export class Account extends BaseApi.Account {
  static name = 'WebApi.Account'

  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger

  /**
   * @param {object} attributes
   * @param {string} attributes.id the account's stable id, never empty
   * @param {string} attributes.email its e-mail address, never empty
   * @param {FileSystem} attributes.fileSystem its library
   * @param {GraphqlClient} attributes.graphqlClient runs its operations
   * @param {Logger} attributes.logger
   * @throws {BaseApi.ArgumentError} when the id or the e-mail address is empty
   */
  constructor ({ id, email, fileSystem, graphqlClient, logger }) {
    super({ id, email, fileSystem })
    this.#graphqlClient = graphqlClient
    this.#logger = logger
  }

  /**
   * The account signed in to the web app, asked with the `User` query. Signed
   * out, the web session is renewed once and the query sent again.
   *
   * @param {object} dependencies
   * @param {GraphqlClient} dependencies.graphqlClient runs the account's operations
   * @param {Logger} dependencies.logger
   * @returns {Promise<Account>}
   * @throws {import('./errors.js').AccessLostError} when nobody is signed in, even after renewing
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').ProtocolError} when the answer has no user id or e-mail address
   */
  static async fetchSignedIn ({ graphqlClient, logger }) {
    const user = await graphqlClient.run(Operations.User)

    return new Account({ id: user.sub, email: user.email, fileSystem: new FileSystem({ graphqlClient, logger }), graphqlClient, logger })
  }

  /**
   * Checks that YoLeo still reaches **this** account, and that the cloud
   * still answers the way YoLeo reads it (UC45, UC46). Three reads, in order,
   * stopping at the first failure:
   * 1. `User`, renewing the web session if it has to: its `sub` must be this
   *    account's id, or the browser is signed in to another account;
   * 2. `LibraryGeneration`: the library's generation is a whole number;
   * 3. `Folders`, for one folder: read like any listing (SH-6).
   *
   * The caller tells the failures apart by the error's kind and `reason`:
   *
   * | Thrown | Means | For the user |
   * |---|---|---|
   * | `NetworkError` | no network, timeout, 5xx | F1: try again later |
   * | `AccessLostError`, `reason: 'signed-out'` | the web login is over and cannot be renewed | F3: sign in again |
   * | `AccessLostError`, `reason: 'another-account'` | the browser is signed in to another account | sign in with the right account, or reconnect YoLeo |
   * | `ProtocolError` | an answer YoLeo no longer understands | F4: YoLeo's own error |
   *
   * @example
   * try {
   *   await account.checkConnectivity()
   * } catch (error) {
   *   if (error instanceof BaseApi.AccessLostError && error.reason === 'another-account') askToSignInAgain()
   * }
   *
   * @returns {Promise<void>}
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {AccessLostError} with reason `'signed-out'` when the web session
   *   cannot be renewed, or `'another-account'` when another account is signed in
   * @throws {import('./errors.js').ProtocolError} on an answer YoLeo does not understand
   */
  async checkConnectivity () {
    const startedAt = Date.now()

    const user = await this.#graphqlClient.run(Operations.User)
    this.#validateIsThisAccount(user)
    await this.#graphqlClient.run(Operations.LibraryGeneration, GENERATION_INPUT)
    await this.#graphqlClient.run(Operations.Folders, FIRST_FOLDER_INPUT)

    this.#logger.info(`connectivity: ok (${CONNECTIVITY_READS} reads in ${Date.now() - startedAt} ms)`, LOG_CONTEXT)
  }

  // With the web API, YoLeo acts as whoever is signed in to the browser, so
  // another account would get every request. Neither id is logged (SE-5).
  #validateIsThisAccount (user) {
    if (user.sub === this.id) return

    const message = 'connectivity: signed in to another account'
    this.#logger.warn(message, LOG_CONTEXT)
    throw new AccessLostError(message, { reason: ANOTHER_ACCOUNT })
  }
}
