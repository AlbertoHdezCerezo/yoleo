import { CloudRejectedError, ProtocolError } from '../errors.js'
import { NodeField } from './nodes/node_definition.js'

/** @typedef {import('../http/response.js').HttpResponse} HttpResponse */
/** @typedef {typeof import('./operation.js').GraphqlOperation} GraphqlOperation */
/** @typedef {import('./nodes/base_node.js').BaseNode} BaseNode */

const UNAUTHORIZED = 401

/** The GraphQL error code of a request sent while signed out. */
const UNAUTHENTICATED = 'UNAUTHENTICATED'

/**
 * What the web app's GraphQL API answered to one operation: whether YoLeo is
 * signed out, and otherwise its result, read into the operation's node, or
 * the WebApi error the answer means (see the table in
 * `docs/design/remarkable-cloud.md`, "WebApi").
 *
 * The API answers a JSON array with one result per operation sent, in the
 * order sent, each `{ data }` or `{ errors }`. An error wins over data that
 * comes with it.
 *
 * @example
 * const [response] = await OperationResponse.eachFromHttpResponse(Operations.User, httpResponse, { count: 1 })
 * if (!response.signedOut) return response.result   // a UserNode
 */
export class OperationResponse {
  /** @type {GraphqlOperation} */
  #operation
  /** @type {number} */
  #status
  /** @type {{ data?: unknown, errors?: unknown } | null} */
  #answer

  /**
   * @param {object} attributes
   * @param {GraphqlOperation} attributes.operation the operation answered
   * @param {number} attributes.status the HTTP status
   * @param {{ data?: unknown, errors?: unknown } | null} attributes.answer its
   *   result, as the API sent it; null when the body was not read (HTTP 401)
   */
  constructor ({ operation, status, answer }) {
    this.#operation = operation
    this.#status = status
    this.#answer = answer
  }

  /**
   * Reads the HTTP answer to a request that sent an operation `count` times,
   * once: one response per operation sent, in the order sent. A 401 means
   * signed out for all of them, and its body is not read.
   *
   * @param {GraphqlOperation} operation the operation sent
   * @param {HttpResponse} httpResponse what the HttpClient returned
   * @param {{ count: number }} sent how many times the request sent the operation
   * @returns {Promise<OperationResponse[]>}
   * @throws {ProtocolError} when the body is not JSON, or not a list of one result per operation sent
   * @throws {import('../errors.js').NetworkError} when the answer breaks off
   */
  static async eachFromHttpResponse (operation, httpResponse, { count }) {
    const { status } = httpResponse
    if (status === UNAUTHORIZED) {
      return Array.from({ length: count }, () => new OperationResponse({ operation, status, answer: null }))
    }

    const results = await httpResponse.json()
    if (!Array.isArray(results) || results.length !== count) {
      throw new ProtocolError(`graphql ${operation.operationName}: unexpected answer (not one result per operation)`)
    }

    return results.map((answer) => new OperationResponse({ operation, status, answer }))
  }

  /**
   * Whether the answer says YoLeo is signed out: HTTP 401, a GraphQL error
   * `UNAUTHENTICATED` (even with data), or data the operation says means
   * signed out.
   *
   * @type {boolean}
   */
  get signedOut () {
    if (this.#status === UNAUTHORIZED || this.#codes.includes(UNAUTHENTICATED)) return true
    return this.#hasData && this.#operation.isSignedOut(this.#answer.data)
  }

  /**
   * What the operation's endpoint answered, read as it declares: into its
   * node, or a plain value (`returns(String)`); null only when the operation
   * is `nullable` and the API answered null.
   *
   * @type {BaseNode | string | null}
   * @throws {CloudRejectedError} on a GraphQL error, with its code, even when data comes with it
   * @throws {ProtocolError} when there is neither data nor an error, the field
   *   is missing or null, or it is not what the operation returns
   */
  get result () {
    const codes = this.#codes
    if (codes.length > 0) {
      const [code] = codes
      throw new CloudRejectedError(`graphql ${this.#operation.operationName}: rejected with ${code ?? 'no code'}`, { code })
    }
    if (!this.#hasData) throw new ProtocolError(`graphql ${this.#operation.operationName}: unexpected answer (no data, no errors)`)

    const { name, endpoint, nullable, returns } = this.#operation.definition
    return new NodeField(endpoint, returns, { nullable }).read(this.#answer.data[endpoint], `${name}.${endpoint}`)
  }

  // The code of each GraphQL error (`extensions.code`), undefined when it has none.
  get #codes () {
    const errors = this.#answer?.errors
    return Array.isArray(errors) ? errors.map((error) => error?.extensions?.code) : []
  }

  get #hasData () {
    const data = this.#answer?.data
    return Boolean(data) && typeof data === 'object'
  }
}
