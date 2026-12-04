import { BaseApi } from '../base_api/base_api.js'
import { ProtocolError } from './errors.js'
import { FileSystem } from './file_system.js'
import { OperationsRegistry } from './graphql/operations_registry.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */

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

  /**
   * @param {object} attributes
   * @param {string} attributes.id the account's stable id, never empty
   * @param {string} attributes.email its e-mail address, never empty
   * @param {FileSystem} attributes.fileSystem its library
   * @param {GraphqlClient} attributes.graphqlClient runs its operations
   * @throws {BaseApi.ArgumentError} when the id or the e-mail address is empty
   */
  constructor ({ id, email, fileSystem, graphqlClient }) {
    super({ id, email, fileSystem })
    this.#graphqlClient = graphqlClient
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
   * @throws {ProtocolError} when the answer has no user id or e-mail address
   */
  static async fetchSignedIn ({ graphqlClient, logger }) {
    const { user } = await graphqlClient.run(OperationsRegistry.USER)
    if (!user?.sub || !user?.email) throw new ProtocolError('graphql User: the user has no sub or no email')

    return new Account({ id: user.sub, email: user.email, fileSystem: new FileSystem({ graphqlClient, logger }), graphqlClient })
  }

  /**
   * Checks that YoLeo still reaches the account, with the `User` query,
   * renewing the web session if it has to.
   *
   * @returns {Promise<void>}
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   * @throws {ProtocolError} on an answer YoLeo does not understand
   */
  async checkConnectivity () {
    await this.#graphqlClient.run(OperationsRegistry.USER)
  }
}
