import { AccessLostError, ProtocolError, SIGNED_OUT } from '../errors.js'
import { LOG_CONTEXT } from '../../log_context.js'
import { OperationResponse } from './operation_response.js'

/** Where every operation is posted. */
const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'

/** @typedef {import('../../../logging/logger.js').Logger} Logger */
/** @typedef {import('../http/client.js').HttpClient} HttpClient */
/** @typedef {import('../session.js').Session} Session */
/** @typedef {typeof import('./operations/base_operation.js').BaseOperation} BaseOperation */
/** @typedef {import('./nodes/base_node.js').BaseNode} BaseNode */
/** @typedef {import('./nodes/paginated_list_node.js').PaginatedListNode} PaginatedListNode */

/**
 * Runs the operations of the web app's GraphQL API through the HttpClient,
 * and returns their result, read into the operation's node. What an answer
 * means is the OperationResponse's to say.
 *
 * The web session lasts one hour, and the API then answers as if nobody were
 * signed in: an operation that finds YoLeo signed out has the Session
 * renewed, and is sent again once.
 *
 * @example
 * const graphqlClient = new GraphqlClient({ httpClient, session, logger })
 * const user = await graphqlClient.run(Operations.User)
 * const documents = await graphqlClient.runEach(Operations.Document, [{ id }, { id: otherId }])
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
   * The HttpClient this client sends with, for the one request to the cloud
   * that is not a GraphQL operation: the PUT of an uploaded file to storage
   * (`Folder#upload`). Every operation goes through `run` instead.
   *
   * @type {HttpClient}
   */
  get httpClient () {
    return this.#httpClient
  }

  /**
   * Sends an operation, alone in a JSON array as the web app sends it, and
   * returns its result, read into the operation's node. Signed out, it has
   * the web session renewed and sends the operation again, once.
   *
   * @param {BaseOperation} operation
   * @param {object} [input] the operation's input
   * @returns {Promise<BaseNode | null>} its result: null only when the operation is nullable
   * @throws {import('../errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {AccessLostError} when still signed out after renewing, or the session cannot be renewed
   * @throws {import('../errors.js').CloudRejectedError} on a GraphQL error other than `UNAUTHENTICATED`
   * @throws {ProtocolError} on HTTP 404 or an answer YoLeo does not understand
   */
  async run (operation, input = {}) {
    const [result] = await this.runEach(operation, [input])
    return result
  }

  /**
   * Sends an operation once per input, all in one request (one JSON array,
   * which the API answers in the same order), and returns their results, in
   * the order of the inputs. It does not split: the caller decides how many
   * go in one request.
   *
   * The request stands or falls as a whole: a GraphQL error in any answer
   * fails it, and signed out in any answer, the web session is renewed and
   * the whole request sent again, once.
   *
   * @example
   * const nodes = await graphqlClient.runEach(Operations.Document, ids.map((id) => ({ id })))
   *
   * @param {BaseOperation} operation
   * @param {object[]} inputs the operation's inputs, one per time it is sent
   * @returns {Promise<Array<BaseNode | null>>} one result per input: null only when the operation is nullable
   * @throws {import('../errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {AccessLostError} when still signed out after renewing, or the session cannot be renewed
   * @throws {import('../errors.js').CloudRejectedError} on a GraphQL error other than `UNAUTHENTICATED` in any answer
   * @throws {ProtocolError} on HTTP 404 or an answer YoLeo does not understand
   */
  async runEach (operation, inputs) {
    const responses = await this.#post(operation, inputs)
    if (!this.#signedOutIn(responses)) return this.#resultsOf(responses)

    await this.#session.renew()

    const responsesAfterRenewal = await this.#post(operation, inputs)
    if (!this.#signedOutIn(responsesAfterRenewal)) return this.#resultsOf(responsesAfterRenewal)

    // Sent again only once, so a renewal that "succeeds" without signing in cannot loop.
    const message = `graphql ${operation.operationName}: still signed out after renewing the web session`
    this.#logger.warn(message, LOG_CONTEXT)
    throw new AccessLostError(message, { reason: SIGNED_OUT })
  }

  /**
   * Runs a paginated operation page after page, from the first, until the
   * last: until a page says none comes after it, or holds no items. Each
   * page's offset is the previous one's plus `limit`, counted here rather
   * than read from the answer, so the offset always moves on.
   *
   * @param {BaseOperation} operation an operation returning a `PaginatedListNode`
   * @param {{ limit: number }} page how many items each request asks for
   * @returns {Promise<PaginatedListNode[]>} every page, in order
   * @throws {ProtocolError} when a page holds the same items as the one before
   *   (the API ignored the offset), and what `run` throws
   */
  async runAllPages (operation, { limit }) {
    return this.#pagesFrom(operation, { limit, offset: 0 }, null)
  }

  async #pagesFrom (operation, page, previous) {
    const list = await this.run(operation, page)
    // Otherwise an API that ignores the offset would be asked for the same page forever.
    if (previous && JSON.stringify(list.nodes) === JSON.stringify(previous.nodes)) {
      const message = `graphql ${operation.operationName}: unexpected answer (the page at offset ${page.offset} repeats the one before)`
      this.#logger.error(message, LOG_CONTEXT)
      throw new ProtocolError(message)
    }
    if (!list.hasNext || list.nodes.length === 0) return [list]

    return [list, ...await this.#pagesFrom(operation, { ...page, offset: page.offset + page.limit }, list)]
  }

  async #post (operation, inputs) {
    const httpResponse = await this.#httpClient.send({
      label: `graphql ${operation.operationName}`,
      url: GRAPHQL_URL,
      method: 'POST',
      body: operation.bodyFor(...inputs)
    })

    return this.#logFailures(() => OperationResponse.eachFromHttpResponse(operation, httpResponse, { count: inputs.length }))
  }

  #signedOutIn (responses) {
    return responses.some((response) => response.signedOut)
  }

  // The first answer that fails fails them all.
  #resultsOf (responses) {
    return this.#logFailures(() => responses.map((response) => response.result))
  }

  // Logs what reading the answer threw; the HttpClient logs its own failures.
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
