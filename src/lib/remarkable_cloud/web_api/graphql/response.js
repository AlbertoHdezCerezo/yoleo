import { CloudRejectedError, ProtocolError } from '../errors.js'

/** @typedef {import('../http/response.js').HttpResponse} HttpResponse */
/** @typedef {import('./operation.js').GraphqlOperation} GraphqlOperation */

const UNAUTHORIZED = 401

/** The GraphQL error code of a request sent while signed out. */
const UNAUTHENTICATED = 'UNAUTHENTICATED'

/**
 * What the web app's GraphQL API answered to one operation: whether YoLeo is
 * signed out, and otherwise its `data` or the WebApi error it means (see the
 * table in `docs/design/remarkable-cloud.md`, "WebApi").
 *
 * The API answers a JSON array with one result per operation, each
 * `{ data }` or `{ errors }`; YoLeo sends one operation at a time.
 *
 * @example
 * const response = await GraphqlResponse.fromHttpResponse(OperationsRegistry.USER, httpResponse)
 * if (!response.signedOut) return response.data
 */
export class GraphqlResponse {
  /** @type {GraphqlOperation} */
  #operation
  /** @type {number} */
  #status
  /** @type {{ data?: unknown, errors?: unknown } | null} */
  #result

  /**
   * @param {object} attributes
   * @param {GraphqlOperation} attributes.operation the operation answered
   * @param {number} attributes.status the HTTP status
   * @param {{ data?: unknown, errors?: unknown } | null} attributes.result its
   *   result, as the API sent it; null when the body was not read (HTTP 401)
   */
  constructor ({ operation, status, result }) {
    this.#operation = operation
    this.#status = status
    this.#result = result
  }

  /**
   * Reads the HTTP answer to an operation. A 401 means signed out, and its
   * body is not read.
   *
   * @param {GraphqlOperation} operation the operation sent
   * @param {HttpResponse} httpResponse what the HttpClient returned
   * @returns {Promise<GraphqlResponse>}
   * @throws {ProtocolError} when the body is not JSON, or not a list of one result
   * @throws {import('../errors.js').NetworkError} when the answer breaks off
   */
  static async fromHttpResponse (operation, httpResponse) {
    const { status } = httpResponse
    if (status === UNAUTHORIZED) return new GraphqlResponse({ operation, status, result: null })

    const answer = await httpResponse.json()
    if (!Array.isArray(answer) || answer.length !== 1) {
      throw new ProtocolError(`graphql ${operation.name}: unexpected answer (not one result)`)
    }

    return new GraphqlResponse({ operation, status, result: answer[0] })
  }

  /**
   * Whether the answer says YoLeo is signed out: HTTP 401, a GraphQL error
   * `UNAUTHENTICATED`, or data the operation says means signed out.
   *
   * @type {boolean}
   */
  get signedOut () {
    if (this.#status === UNAUTHORIZED || this.#codes.includes(UNAUTHENTICATED)) return true
    return this.#hasData && this.#operation.isSignedOut(this.#result.data)
  }

  /**
   * The operation's `data`.
   *
   * @type {object}
   * @throws {CloudRejectedError} on a GraphQL error, with its code
   * @throws {ProtocolError} when there is neither data nor an error
   */
  get data () {
    const codes = this.#codes
    if (codes.length > 0) {
      const [code] = codes
      throw new CloudRejectedError(`graphql ${this.#operation.name}: rejected with ${code ?? 'no code'}`, { code })
    }
    if (this.#hasData) return this.#result.data

    throw new ProtocolError(`graphql ${this.#operation.name}: unexpected answer (no data, no errors)`)
  }

  // The code of each GraphQL error (`extensions.code`), undefined when it has none.
  get #codes () {
    const errors = this.#result?.errors
    return Array.isArray(errors) ? errors.map((error) => error?.extensions?.code) : []
  }

  get #hasData () {
    const data = this.#result?.data
    return Boolean(data) && typeof data === 'object'
  }
}
