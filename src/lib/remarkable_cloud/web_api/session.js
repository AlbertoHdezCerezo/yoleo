import { AccessLostError, ProtocolError, SIGNED_OUT } from './errors.js'
import { LOG_CONTEXT } from '../log_context.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./http/client.js').HttpClient} HttpClient */

/** reMarkable's login, which sends the browser back to the web app with a new session when it can. */
const LOGIN_URL = 'https://app.remarkable.com/api/auth/login?returnTo=%2F'

/** Where the login's redirects end once the session is renewed: the web app. */
const RENEWED_AT = 'https://app.remarkable.com/'

/** Where they end when it cannot be: reMarkable's sign-in page (`/u/login/identifier`). */
const SIGN_IN_PAGE = 'https://auth.remarkable.com/u/login/'

/**
 * The web session the browser keeps for app.remarkable.com once the user signs
 * in at my.remarkable.com, and its silent renewal.
 *
 * The session (the `appSession` cookies) lasts one hour, and API requests
 * never extend it. Only a pass through reMarkable's login renews it, and the
 * login remembers the user for three days after its last use (the `auth0`
 * cookie of auth.remarkable.com). So renewing is a GET of
 * `/api/auth/login?returnTo=%2F`, with `credentials: 'include'`, letting the
 * browser follow the redirects (`/authorize`, `/api/auth/callback`); where they
 * end says what happened. YoLeo never sees a cookie on the way (SE-5). See
 * PROTOCOL.md, "Web API › Signing in".
 *
 * Operations that find YoLeo signed out at the same moment share one renewal.
 *
 * @example
 * const session = new Session({ httpClient, logger })
 * await session.renew()
 * // ends at https://app.remarkable.com/              → renewed
 * // ends at https://auth.remarkable.com/u/login/…   → WebApi.AccessLostError, reason 'signed-out'
 * // ends anywhere else                              → WebApi.ProtocolError
 */
export class Session {
  /** @type {HttpClient} */
  #httpClient
  /** @type {Logger} */
  #logger
  /** @type {Promise<void> | null} the renewal under way, shared by every operation that asks for one */
  #renewal = null

  /**
   * @param {object} dependencies
   * @param {HttpClient} dependencies.httpClient sends the login request
   * @param {Logger} dependencies.logger
   */
  constructor ({ httpClient, logger }) {
    this.#httpClient = httpClient
    this.#logger = logger
  }

  /**
   * Renews the web session; while a renewal is under way, waits for that one
   * instead of starting another.
   *
   * @returns {Promise<void>} once the session is renewed
   * @throws {AccessLostError} with reason `'signed-out'` when the user must sign in again
   * @throws {ProtocolError} when the redirects end anywhere else
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   */
  async renew () {
    this.#renewal ??= this.#renewOnce()
    return this.#renewal
  }

  async #renewOnce () {
    try {
      await this.#followTheLogin()
    } finally {
      this.#renewal = null
    }
  }

  async #followTheLogin () {
    const startedAt = Date.now()
    this.#logger.info('signed out; renewing the web session', LOG_CONTEXT)

    const { url } = await this.#httpClient.send({ label: 'GET login', url: LOGIN_URL })

    if (url === RENEWED_AT) {
      this.#logger.info(`web session renewed in ${Date.now() - startedAt} ms`, LOG_CONTEXT)
      return
    }

    if (url.startsWith(SIGN_IN_PAGE)) {
      this.#logger.warn('web session cannot be renewed: the user must sign in again', LOG_CONTEXT)
      throw new AccessLostError('the web session cannot be renewed: the user must sign in again', { reason: SIGNED_OUT })
    }

    // Only the host: the rest of the address may carry the login's state.
    const host = URL.canParse(url) ? new URL(url).host : 'no address'
    this.#logger.error(`web session renewal ended at an unexpected address on ${host}`, LOG_CONTEXT)
    throw new ProtocolError(`the web session renewal ended at an unexpected address on ${host}`)
  }
}
