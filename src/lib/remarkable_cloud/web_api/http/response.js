import { NetworkError, ProtocolError } from '../errors.js'

/**
 * What a reMarkable host answered to one request, once `HttpClient` has followed
 * the redirects: its status, where it ended, and its body read as JSON.
 *
 * @example
 * const httpResponse = await httpClient.send({ label: 'GET login', url: LOGIN_URL })
 * httpResponse.status // 200
 * httpResponse.url    // 'https://app.remarkable.com/'
 */
export class HttpResponse {
  /** @type {string} */
  #label
  /** @type {Response} */
  #response

  /**
   * @param {string} label what was requested, for error messages (`'graphql User'`)
   * @param {Response} response what `fetch` resolved with
   */
  constructor (label, response) {
    this.#label = label
    this.#response = response
  }

  /** @type {number} the HTTP status */
  get status () {
    return this.#response.status
  }

  /** @type {string} the address the request ended at, after the redirects */
  get url () {
    return this.#response.url
  }

  /**
   * The body, read as JSON.
   *
   * @returns {Promise<unknown>}
   * @throws {NetworkError} when the connection breaks while the body is read
   * @throws {ProtocolError} when the body is not JSON
   */
  async json () {
    const text = await this.#text()

    try {
      return JSON.parse(text)
    } catch {
      // No cause: the parser's message quotes the body, which is never logged (SE-5).
      throw new ProtocolError(`${this.#label}: the answer is not JSON (HTTP ${this.status})`)
    }
  }

  async #text () {
    try {
      return await this.#response.text()
    } catch (error) {
      throw new NetworkError(`${this.#label}: the answer broke off (HTTP ${this.status})`, { cause: error })
    }
  }
}
