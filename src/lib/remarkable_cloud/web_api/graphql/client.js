import { AccessLostError, ProtocolError, SIGNED_OUT } from '../errors.js'
import { LOG_CONTEXT } from '../http/client.js'
import { OperationsRegistry } from './operations_registry.js'
import { GraphqlResponse } from './response.js'

/** @typedef {import('../../../logging/logger.js').Logger} Logger */
/** @typedef {import('../http/client.js').HttpClient} HttpClient */
/** @typedef {import('../session.js').Session} Session */
/** @typedef {import('./operation.js').GraphqlOperation} GraphqlOperation */

/**
 * Runs the operations of the web app's GraphQL API through the HttpClient,
 * and returns their data. What an answer means is the GraphqlResponse's to
 * say.
 *
 * The web session lasts one hour, and the API then answers as if nobody were
 * signed in: an operation that finds YoLeo signed out has the Session
 * renewed, and is sent again once.
 *
 * @example
 * const graphqlClient = new GraphqlClient({ httpClient, session, logger })
 * const { user } = await graphqlClient.run(OperationsRegistry.USER)
 */
export class GraphqlClient {
  /** @type {HttpClient} */
  #httpClient
  /** @type {Session} */
  #session
  /** @type {Logger} */
  #logger

  /**
   * @param {object} dependencies
   * @param {HttpClient} dependencies.httpClient sends the requests
   * @param {Session} dependencies.session renews the web session when an operation finds YoLeo signed out
   * @param {Logger} dependencies.logger
   */
  constructor ({ httpClient, session, logger }) {
    this.#httpClient = httpClient
    this.#session = session
    this.#logger = logger
  }

  /**
   * Sends an operation, alone in a JSON array as the web app does, and returns
   * its `data`. Signed out, it has the web session renewed and sends the
   * operation again, once.
   *
   * @param {GraphqlOperation} operation
   * @param {object} [variables] the operation's variables
   * @returns {Promise<object>} the operation's `data`
   * @throws {import('../errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {AccessLostError} when still signed out after renewing, or the session cannot be renewed
   * @throws {import('../errors.js').CloudRejectedError} on a GraphQL error other than `UNAUTHENTICATED`
   * @throws {ProtocolError} on HTTP 404 or an answer YoLeo does not understand
   */
  async run (operation, variables = {}) {
    const response = await this.#send(operation, variables)
    if (!response.signedOut) return this.#logFailures(() => response.data)

    await this.#session.renew()

    const responseAfterRenewal = await this.#send(operation, variables)
    if (!responseAfterRenewal.signedOut) return this.#logFailures(() => responseAfterRenewal.data)

    // Sent again only once, so a renewal that "succeeds" without signing in cannot loop.
    const message = `graphql ${operation.name}: still signed out after renewing the web session`
    this.#logger.warn(message, LOG_CONTEXT)
    throw new AccessLostError(message, { reason: SIGNED_OUT })
  }

  async #send (operation, variables) {
    const httpResponse = await this.#httpClient.send({
      label: `graphql ${operation.name}`,
      url: OperationsRegistry.URL,
      method: 'POST',
      body: operation.bodyFor(variables)
    })

    return this.#logFailures(() => GraphqlResponse.fromHttpResponse(operation, httpResponse))
  }

  // Logs what reading the answer threw; the HttpClient logs its own failures.
  // The messages hold the operation, statuses and codes only (SE-5).
  async #logFailures (read) {
    try {
      return await read()
    } catch (error) {
      if (error instanceof ProtocolError) this.#logger.error(error.message, LOG_CONTEXT)
      else this.#logger.warn(error.message, LOG_CONTEXT)
      throw error
    }
  }
}
