import { LOG_CONTEXT } from '../../log_context.js'
import { NetworkError, ProtocolError } from '../errors.js'
import { HttpResponse } from './response.js'

/** @typedef {import('../../../logging/logger.js').Logger} Logger */

/** How long a request may take, redirects and body included, unless told otherwise. */
const DEFAULT_TIMEOUT_MS = 30_000

const NOT_FOUND = 404
const FIRST_SERVER_ERROR = 500

/**
 * The only code that sends requests to reMarkable, but for the event stream
 * (`EventsApi`, which must not send the cookie nor time out): the GraphQL
 * client, the web session and the events address all send through it.
 *
 * Every request is sent with `credentials: 'include'`, so the browser attaches
 * the web session the user got by signing in at my.remarkable.com: the
 * `appSession` cookies of app.remarkable.com. YoLeo never reads, stores or
 * logs them (SE-5); it cannot even read them, as they are HttpOnly. The
 * extension's host permissions are what let the browser attach them, so a
 * request can only use the session on the hosts the manifest grants (SE-6).
 *
 * @example
 * const httpClient = new HttpClient({ logger, fetch })
 * const httpResponse = await httpClient.send({ label: 'GET login', url: LOGIN_URL })
 */
export class HttpClient {
  /** @type {Logger} */
  #logger
  /** @type {typeof fetch} */
  #fetch
  /** @type {number} */
  #timeoutMs

  /**
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   * @param {typeof fetch} dependencies.fetch sends the requests
   * @param {number} [dependencies.timeoutMs] how long a request may take (30 seconds unless given)
   */
  constructor ({ logger, fetch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    this.#logger = logger
    this.#fetch = fetch
    this.#timeoutMs = timeoutMs
  }

  /**
   * Sends a request with the browser's web session, follows its redirects,
   * and returns the answer where they ended.
   *
   * @param {object} request
   * @param {string} request.label what is requested, for the logs and errors (`'graphql User'`)
   * @param {string} request.url the full HTTPS address
   * @param {'GET' | 'POST'} [request.method] GET unless given
   * @param {string} [request.body] a JSON body
   * @returns {Promise<HttpResponse>}
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {ProtocolError} on HTTP 404
   */
  async send ({ label, url, method = 'GET', body }) {
    const startedAt = Date.now()

    try {
      const response = await this.#fetchAnswer({ label, url, method, body, startedAt })
      this.#logger.info(`${label}: ${response.status} in ${Date.now() - startedAt} ms`, LOG_CONTEXT)

      if (response.status >= FIRST_SERVER_ERROR) throw new NetworkError(`${label}: HTTP ${response.status}`)
      if (response.status === NOT_FOUND) throw new ProtocolError(`${label}: HTTP ${response.status}`)
      return new HttpResponse(label, response)
    } catch (error) {
      // The messages hold the label, statuses and durations only (SE-5).
      if (error instanceof ProtocolError) this.#logger.error(error.message, LOG_CONTEXT)
      else this.#logger.warn(error.message, LOG_CONTEXT)
      throw error
    }
  }

  async #fetchAnswer ({ label, url, method, body, startedAt }) {
    // Called unbound: the browser's fetch refuses any `this` but the global one.
    const fetch = this.#fetch

    try {
      return await fetch(url, {
        method,
        credentials: 'include',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(this.#timeoutMs)
      })
    } catch (error) {
      throw new NetworkError(`${label}: no answer after ${Date.now() - startedAt} ms (${error.name})`, { cause: error })
    }
  }
}
