import { randomUUID } from 'node:crypto'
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

/** A made-up signed-in user, with the fields the web app's recorded `User` query asks for; never a real account (SE-5). */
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
 * @typedef {object} LibraryItem an item of the stub's library
 * @property {string} id
 * @property {'folder' | 'document'} type
 * @property {string} name
 * @property {string | null} parentId null at the top level, `'trash'` in the trash
 */

const TOP_LEVEL_ID = 'root'

/** The library's generation the stub starts from: the recorded one. */
export const RECORDED_GENERATION = OPERATIONS.LibraryGeneration.response.data.files.generation

// The answers to each operation, in the recorded shapes, from the cloud's
// state. Like the web API, they check nothing: a folder is created under any
// parent, even a missing one.
const operationAnswers = {
  User: () => ({ data: { user: FAKE_USER } }),

  Folders: ({ library }, { limit, offset }) => {
    const folders = library.filter(({ type }) => type === 'folder')
    const nodes = folders.slice(offset, offset + limit).map(({ id, name, parentId }) => (
      { __typename: 'Folder', id, name, parentId, hash: `hash-${id}`, count: 0, updatedAt: '2026-12-04T08:36:14.953Z' }
    ))
    const pageInfo = { hasNext: offset + limit < folders.length, count: folders.length, offset, __typename: 'PageInfo' }
    return { data: { folders: { nodes, pageInfo, __typename: 'PaginatedFolders' } } }
  },

  // An unknown id and a folder's id both answer null, with no error.
  Document: ({ library }, { id }) => {
    const document = library.find((item) => item.id === id && item.type === 'document')
    if (!document) return { data: { document: null } }

    const { name, parentId } = document
    return { data: { document: { __typename: 'Document', id, name, type: 'PDF', hash: `hash-${id}`, parentId } } }
  },

  CreateFolder: ({ library }, { input: { name, parentId } }) => {
    const id = randomUUID()
    library.push({ id, type: 'folder', name, parentId: parentId === TOP_LEVEL_ID ? null : parentId })
    return {
      data: {
        createFolder: { id, name, parentId, updatedAt: '2026-12-04T08:36:14.953Z', __typename: 'Folder', pinned: false }
      }
    }
  },

  LibraryGeneration: ({ generation }) => ({ data: { files: { generation, __typename: 'PaginatedFiles' } } })
}

/** The answer to an operation the stub does not know, as the API answers a query it cannot run. */
const unknownOperation = (name) => ({
  errors: [{ message: `webCloudStub does not answer ${name}`, extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }]
})

/**
 * The result the stub answers one GraphQL operation with: while the session
 * is not valid, its recorded signed-out answer (`User`: `{ user: null }`;
 * `Document`: `{ document: null }` together with the `UNAUTHENTICATED` error),
 * or the `UNAUTHENTICATED` error for an operation recorded only signed in;
 * otherwise an answer from the library.
 *
 * @param {{ library: LibraryItem[], generation: number }} cloud the cloud's state
 * @param {{ operationName: string, variables: object }} operation
 * @param {boolean} sessionValid
 * @returns {object}
 */
function webCloudResult (cloud, { operationName, variables }, sessionValid) {
  if (!sessionValid) return RECORDED_OPERATIONS[operationName]?.signedOutResponse ?? UNAUTHENTICATED

  const answerFor = operationAnswers[operationName]
  return answerFor ? answerFor(cloud, variables) : unknownOperation(operationName)
}

/**
 * A stand-in for app.remarkable.com and its login, answering `fetch` as the
 * recorded web API does: the `User`, `Folders`, `Document`, `CreateFolder`
 * and `LibraryGeneration` operations, from a small library seeded per test,
 * and the login's redirects.
 *
 * - `signedIn`: whether the web session is valid at first;
 * - `login`: what the login does: `'renews'` (reMarkable's login remembers the
 *   user, so the session is renewed), `'signed-out'` (it ends at the sign-in
 *   page) or `'renews-without-signing-in'` (it ends at the web app, and the
 *   API still answers signed out);
 * - `library`: the items the account holds; the stub changes it as operations
 *   create items, so a test reads it back as `cloud.library`;
 * - `generation`: the library's generation (the recorded one unless given);
 *   a test changes it as `cloud.generation`.
 *
 * The login answers after a timer, like the real redirects take a moment, so
 * requests sent together all find YoLeo signed out before it is renewed.
 *
 * @example
 * const cloud = webCloudStub({
 *   library: [
 *     { id: 'b7d2…', type: 'folder', name: 'Books', parentId: null },
 *     { id: '9f1c…', type: 'document', name: 'Dune', parentId: 'b7d2…' }
 *   ]
 * })
 * cloud.requests   // what was sent
 * cloud.library    // the library after the test
 *
 * @param {{ signedIn?: boolean, login?: 'renews' | 'signed-out' | 'renews-without-signing-in', library?: LibraryItem[], generation?: number }} [cloud]
 * @returns {{ fetch: typeof fetch, requests: Array<{ url: string } & RequestInit>, library: LibraryItem[], generation: number }}
 */
export function webCloudStub ({ signedIn = true, login = 'renews', library = [], generation = RECORDED_GENERATION } = {}) {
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
      return graphqlAnswer(...JSON.parse(init.body).map((operation) => webCloudResult(cloud, operation, sessionValid)))
    }
    return answer({ status: 404, url })
  }

  const cloud = { fetch, requests, library: library.map((item) => ({ ...item })), generation }
  return cloud
}

/**
 * The cloud, answering the operation `operationName` with `result` instead:
 * for answers the web API should never give.
 *
 * @param {ReturnType<typeof webCloudStub>} cloud
 * @param {string} operationName
 * @param {object} result
 */
export function answeringWith (cloud, operationName, result) {
  const fetch = async (url, init) => {
    if (url !== GRAPHQL_URL || JSON.parse(init.body)[0].operationName !== operationName) return cloud.fetch(url, init)

    cloud.requests.push({ url, ...init })
    return graphqlAnswer(result)
  }
  return { ...cloud, fetch }
}

/** The names of the GraphQL operations sent, in order. */
export const operationsSent = (requests) => requests
  .filter(({ url }) => url === GRAPHQL_URL)
  .flatMap(({ body }) => JSON.parse(body).map(({ operationName }) => operationName))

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
  return { httpClient, session, graphqlClient: new GraphqlClient({ httpClient, session, logger }), logger, store }
}
