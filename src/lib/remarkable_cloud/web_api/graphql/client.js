import { BaseApi } from '../../base_api/base_api.js'
import { AccessLostError, ProtocolError, SIGNED_OUT } from '../errors.js'
import { LOG_CONTEXT } from '../http/client.js'
import { OperationsRegistry } from './operations_registry.js'
import { OperationResponse } from './operation_response.js'
import { RunContext } from './run_context.js'
import { AFTER_OPERATION_ENDS, BEFORE_OPERATION_STARTS } from './validators/base_validator.js'

/** @typedef {import('../../../logging/logger.js').Logger} Logger */
/** @typedef {import('../http/client.js').HttpClient} HttpClient */
/** @typedef {import('../session.js').Session} Session */
/** @typedef {typeof import('./operation.js').GraphqlOperation} GraphqlOperation */
/** @typedef {import('./nodes/base_node.js').BaseNode} BaseNode */
/** @typedef {import('./nodes/paginated_list_node.js').PaginatedListNode} PaginatedListNode */

/**
 * Runs the operations of the web app's GraphQL API through the HttpClient:
 * checks the input against the operation's validations, sends it, and
 * returns its result, read into the operation's node and checked against its
 * result validations. What an answer means is the OperationResponse's to say.
 *
 * The web session lasts one hour, and the API then answers as if nobody were
 * signed in: an operation that finds YoLeo signed out has the Session
 * renewed, and is sent again once.
 *
 * @example
 * const graphqlClient = new GraphqlClient({ httpClient, session, logger })
 * const user = await graphqlClient.run(OperationsRegistry.USER)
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
   * Runs an operation: its validators that run before it starts, in order,
   * stopping at the first failure with nothing sent; then the operation,
   * alone in a JSON array as the web app sends it; then its validators that
   * run after it ends, on the result. Every validator gets the same
   * RunContext. Signed out, it has the web session renewed and sends the
   * operation again, once.
   *
   * @param {GraphqlOperation} operation
   * @param {object} [input] the operation's input
   * @returns {Promise<BaseNode | null>} its result: null only when the operation is nullable
   * @throws {BaseApi.ArgumentError} when a validator fails before the operation starts; nothing is sent
   * @throws {import('../errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {AccessLostError} when still signed out after renewing, or the session cannot be renewed
   * @throws {import('../errors.js').CloudRejectedError} on a GraphQL error other than `UNAUTHENTICATED`
   * @throws {ProtocolError} on HTTP 404 or an answer YoLeo does not understand
   */
  async run (operation, input = {}) {
    const context = new RunContext({ input, graphqlClient: this, operations: OperationsRegistry })
    await this.#validateBeforeItStarts(operation, context)
    const result = await this.#send(operation, input)
    await this.#logFailures(() => operation.validate(AFTER_OPERATION_ENDS, context.withResult(result)))
    return result
  }

  /**
   * Runs a paginated operation page after page, from the first, until the
   * last.
   *
   * @param {GraphqlOperation} operation an operation returning a `PaginatedListNode`
   * @param {{ limit: number }} page how many items each request asks for
   * @returns {Promise<PaginatedListNode[]>} every page, in order
   * @throws what `run` throws
   */
  async runAllPages (operation, { limit }) {
    return this.#pagesFrom(operation, { limit, offset: 0 })
  }

  async #pagesFrom (operation, page) {
    const list = await this.run(operation, page)
    if (!list.hasNext) return [list]

    return [list, ...await this.#pagesFrom(operation, list.next(page.limit))]
  }

  // A validator's own failure is logged here; one from a request it sent was logged by that request.
  async #validateBeforeItStarts (operation, context) {
    try {
      await operation.validate(BEFORE_OPERATION_STARTS, context)
    } catch (error) {
      if (error instanceof BaseApi.ArgumentError) this.#logger.warn(error.message, LOG_CONTEXT)
      throw error
    }
  }

  async #send (operation, input) {
    const response = await this.#post(operation, input)
    if (!response.signedOut) return this.#logFailures(() => response.result)

    await this.#session.renew()

    const responseAfterRenewal = await this.#post(operation, input)
    if (!responseAfterRenewal.signedOut) return this.#logFailures(() => responseAfterRenewal.result)

    // Sent again only once, so a renewal that "succeeds" without signing in cannot loop.
    const message = `graphql ${operation.operationName}: still signed out after renewing the web session`
    this.#logger.warn(message, LOG_CONTEXT)
    throw new AccessLostError(message, { reason: SIGNED_OUT })
  }

  async #post (operation, input) {
    const httpResponse = await this.#httpClient.send({
      label: `graphql ${operation.operationName}`,
      url: OperationsRegistry.URL,
      method: 'POST',
      body: operation.bodyFor(input)
    })

    return this.#logFailures(() => OperationResponse.fromHttpResponse(operation, httpResponse))
  }

  // Logs what reading or checking the answer threw; the HttpClient logs its own failures.
  // The messages hold the operation, statuses, codes and ids only (SE-5).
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
