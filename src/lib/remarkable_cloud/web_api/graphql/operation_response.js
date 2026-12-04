import { CloudRejectedError, ProtocolError } from '../errors.js'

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
 * The API answers a JSON array with one result per operation, each
 * `{ data }` or `{ errors }`; YoLeo sends one operation at a time. An error
 * wins over data that comes with it.
 *
 * @example
 * const response = await OperationResponse.fromHttpResponse(OperationsRegistry.USER, httpResponse)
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
   * Reads the HTTP answer to an operation, once. A 401 means signed out, and
   * its body is not read.
   *
   * @param {GraphqlOperation} operation the operation sent
   * @param {HttpResponse} httpResponse what the HttpClient returned
   * @returns {Promise<OperationResponse>}
   * @throws {ProtocolError} when the body is not JSON, or not a list of one result
   * @throws {import('../errors.js').NetworkError} when the answer breaks off
   */
  static async fromHttpResponse (operation, httpResponse) {
    const { status } = httpResponse
    if (status === UNAUTHORIZED) return new OperationResponse({ operation, status, answer: null })

    const results = await httpResponse.json()
    if (!Array.isArray(results) || results.length !== 1) {
      throw new ProtocolError(`graphql ${operation.operationName}: unexpected answer (not one result)`)
    }

    return new OperationResponse({ operation, status, answer: results[0] })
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
   * What the operation's endpoint answered, read into its node: null only when the operation
   * is `nullable` and the API answered null.
   *
   * @type {BaseNode | null}
   * @throws {CloudRejectedError} on a GraphQL error, with its code, even when data comes with it
   * @throws {ProtocolError} when there is neither data nor an error, the field
   *   is missing or null, or it is not the node the operation returns
   */
  get result () {
    const codes = this.#codes
    if (codes.length > 0) {
      const [code] = codes
      throw new CloudRejectedError(`graphql ${this.#operation.operationName}: rejected with ${code ?? 'no code'}`, { code })
    }
    if (!this.#hasData) throw new ProtocolError(`graphql ${this.#operation.operationName}: unexpected answer (no data, no errors)`)

    const { endpoint, nullable, returns } = this.#operation.definition
    const value = this.#answer.data[endpoint]
    if (value === null && nullable) return null
    if (value === null || value === undefined) {
      throw new ProtocolError(`graphql ${this.#operation.operationName}: unexpected answer (no ${endpoint})`)
    }
    return returns.fromGraphql(value)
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
