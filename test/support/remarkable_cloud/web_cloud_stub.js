import { readFileSync } from 'node:fs'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { GraphqlClient } from '../../../src/lib/remarkable_cloud/web_api/graphql/client.js'
import { HttpClient } from '../../../src/lib/remarkable_cloud/web_api/http/client.js'
import { Session } from '../../../src/lib/remarkable_cloud/web_api/session.js'

const OPERATIONS = JSON.parse(readFileSync(
  new URL('../../fixtures/remarkable_cloud/golden/web_api/operations.json', import.meta.url),
  'utf8'
))

/** The operations the web app sent, by name, as recorded in `operations.json`. */
export const RECORDED_OPERATIONS = OPERATIONS

/** The `User` operation as the web app sent it: `query`, `variables` and `signedOutResponse`. */
export const RECORDED_USER = OPERATIONS.User

/** A made-up signed-in user, with the fields the `User` query asks for; never a real account (SE-5). */
export const FAKE_USER = {
  name: 'reader@example.com',
  email: 'reader@example.com',
  familyName: null,
  givenName: null,
  organization: null,
  connection: null,
  organizationDisplayName: null,
  subscription: null,
  emailVerified: true,
  tectonic: null,
  sub: 'auth0|account-fixture',
  roles: [],
  __typename: 'User'
}

export const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'
export const LOGIN_URL = 'https://app.remarkable.com/api/auth/login?returnTo=%2F'
export const RENEWED_URL = 'https://app.remarkable.com/'
export const SIGN_IN_URL = 'https://auth.remarkable.com/u/login/identifier?state=state-fixture'

/**
 * An answer as `fetch` resolves with it, reduced to what HttpClient reads.
 *
 * @param {{ status?: number, url?: string, body?: string }} [answer]
 */
export function answer ({ status = 200, url = GRAPHQL_URL, body = '' } = {}) {
  return { status, url, text: async () => body }
}

/** An answer whose body is `json`, as JSON. */
export const jsonAnswer = (json, options) => answer({ ...options, body: JSON.stringify(json) })

/** The answer to a GraphQL request with these results, one per operation. */
export const graphqlAnswer = (...results) => jsonAnswer(results)

/** The GraphQL error the API answers a request sent while signed out with. */
export const UNAUTHENTICATED = {
  errors: [{ message: 'Access denied! You need to be authenticated to perform this action!', extensions: { code: 'UNAUTHENTICATED' } }],
  data: null
}

/**
 * A stand-in for app.remarkable.com and its login, answering `fetch` as the
 * recorded web API does: the `User` query, and the login's redirects.
 *
 * - `signedIn`: whether the web session is valid at first;
 * - `login`: what the login does: `'renews'` (reMarkable's login remembers the
 *   user, so the session is renewed), `'signed-out'` (it ends at the sign-in
 *   page) or `'renews-without-signing-in'` (it ends at the web app, and the
 *   API still answers signed out).
 *
 * The login answers after a timer, like the real redirects take a moment, so
 * requests sent together all find YoLeo signed out before it is renewed.
 *
 * @param {{ signedIn?: boolean, login?: 'renews' | 'signed-out' | 'renews-without-signing-in' }} [cloud]
 * @returns {{ fetch: typeof fetch, requests: Array<{ url: string } & RequestInit> }}
 */
export function webCloudStub ({ signedIn = true, login = 'renews' } = {}) {
  const requests = []
  let sessionValid = signedIn

  const answerTheLogin = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (login === 'signed-out') return answer({ url: SIGN_IN_URL, body: '<html></html>' })

    if (login === 'renews') sessionValid = true
    return answer({ url: RENEWED_URL, body: '<html></html>' })
  }

  const fetch = async (url, init) => {
    requests.push({ url, ...init })

    if (url === LOGIN_URL) return answerTheLogin()
    if (url === GRAPHQL_URL) {
      return graphqlAnswer(sessionValid ? { data: { user: FAKE_USER } } : RECORDED_USER.signedOutResponse)
    }
    return answer({ status: 404, url })
  }

  return { fetch, requests }
}

/** A logger keeping its logs in memory, and its store to read them back. */
export function memoryLogger () {
  const store = new MemoryLogStore()
  return { logger: new Logger({ store }), store }
}

/**
 * The web API's clients wired as `WebApi.connect` wires them, sending with
 * `fetch`, and the store of their logs.
 *
 * @param {{ fetch: typeof fetch, timeoutMs?: number }} options
 */
export function webApiClients ({ fetch, timeoutMs }) {
  const { logger, store } = memoryLogger()
  const httpClient = new HttpClient({ logger, fetch, timeoutMs })
  const session = new Session({ httpClient, logger })
  return { httpClient, session, graphqlClient: new GraphqlClient({ httpClient, session, logger }), store }
}
