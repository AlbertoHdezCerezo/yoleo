import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import {
  answer,
  graphqlAnswer,
  GRAPHQL_URL,
  jsonAnswer,
  LOGIN_URL,
  UNAUTHENTICATED,
  webApiClients,
  webCloudStub
} from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const CREATE_FOLDER = new GraphqlOperation({
  name: 'CreateFolder',
  query: 'mutation CreateFolder($input: CreateFolderInput!) {\n  createFolder(input: $input) {\n    id\n  }\n}'
})

const USER = new GraphqlOperation({
  name: 'User',
  query: 'query User {\n  user {\n    sub\n  }\n}',
  signedOutWhen: (data) => data.user === null
})

const FOLDER = { createFolder: { id: 'bff16977-eb6a-44a2-adc3-9593b4796421' } }
const VARIABLES = { input: { name: 'Books', parentId: 'root' } }

const loginRequests = (requests) => requests.filter(({ url }) => url === LOGIN_URL)
const graphqlRequests = (requests) => requests.filter(({ url }) => url === GRAPHQL_URL)

// A GraphqlClient whose GraphQL requests `answerGraphql` answers, one call per
// request; the login renews unless told otherwise. Every request is kept.
function aClient (answerGraphql, { login = 'renews' } = {}) {
  const cloud = webCloudStub({ login })
  let sent = 0
  const fetch = async (url, init) => {
    if (url !== GRAPHQL_URL) return cloud.fetch(url, init)

    cloud.requests.push({ url, ...init })
    sent += 1
    return answerGraphql({ url, ...init }, sent)
  }
  const { graphqlClient, store } = webApiClients({ fetch })

  return { graphqlClient, store, requests: cloud.requests }
}

// Answers the first request signed out (as `signedOut`), and the next ones with `data`.
const signedOutOnce = (signedOut, data) => (_, count) => count === 1 ? signedOut : graphqlAnswer({ data })

describe('GraphqlClient', () => {
  describe('#run', () => {
    test('returns the operation\'s data', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer({ data: FOLDER }))

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES)).resolves.toEqual(FOLDER)
    })

    test('posts the operation alone in a JSON array, with the browser\'s web session', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer({ data: FOLDER }))

      await graphqlClient.run(CREATE_FOLDER, VARIABLES)

      expect(requests).toEqual([expect.objectContaining({
        url: GRAPHQL_URL,
        method: 'POST',
        credentials: 'include',
        body: CREATE_FOLDER.bodyFor(VARIABLES)
      })])
    })

    test('fails with a NetworkError when there is no answer', async () => {
      const { graphqlClient } = aClient(async () => { throw new TypeError('Failed to fetch') })

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES)).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with a NetworkError on HTTP 5xx', async () => {
      const { graphqlClient } = aClient(() => jsonAnswer({ errors: [] }, { status: 503 }))

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES)).rejects.toThrow(WebApi.NetworkError)
    })

    test.each([
      ['HTTP 401', answer({ status: 401 })],
      ['a GraphQL error UNAUTHENTICATED', graphqlAnswer(UNAUTHENTICATED)]
    ])('renews the web session on %s and sends the operation again', async (_, signedOut) => {
      const { graphqlClient, requests } = aClient(signedOutOnce(signedOut, FOLDER))

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES)).resolves.toEqual(FOLDER)
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests)).toHaveLength(2)
    })

    test('renews the web session when the operation\'s data says it is signed out', async () => {
      const { graphqlClient, requests } = aClient(signedOutOnce(graphqlAnswer({ data: { user: null } }), { user: { sub: 'auth0|account-fixture' } }))

      await expect(graphqlClient.run(USER)).resolves.toEqual({ user: { sub: 'auth0|account-fixture' } })
      expect(loginRequests(requests)).toHaveLength(1)
    })

    test('fails with an AccessLostError, sending the operation only once more, when still signed out after renewing', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer(UNAUTHENTICATED), { login: 'renews-without-signing-in' })

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests)).toHaveLength(2)
    })

    test('fails with an AccessLostError when the web session cannot be renewed', async () => {
      const { graphqlClient, requests } = aClient(() => answer({ status: 401 }), { login: 'signed-out' })

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      expect(graphqlRequests(requests)).toHaveLength(1)
    })

    test('renews once for operations that find YoLeo signed out at the same moment', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })

      await Promise.all([graphqlClient.run(USER), graphqlClient.run(USER), graphqlClient.run(USER)])

      expect(loginRequests(cloud.requests)).toHaveLength(1)
      expect(graphqlRequests(cloud.requests)).toHaveLength(6)
    })

    test('fails with a CloudRejectedError, with its code, on another GraphQL error', async () => {
      const tooLarge = { errors: [{ message: 'File size 209715201 exceeds maximum allowed size', extensions: { code: 'VALIDATION_ERROR' } }], data: null }
      const { graphqlClient } = aClient(() => jsonAnswer([tooLarge], { status: 400 }))

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'VALIDATION_ERROR' }))
    })

    test.each([
      ['HTTP 404', answer({ status: 404, body: 'Not found' })],
      ['an answer that is not JSON', answer({ body: '<html></html>' })],
      ['an answer with no data and no errors', graphqlAnswer({})]
    ])('fails with a ProtocolError on %s', async (_, unexpected) => {
      const { graphqlClient } = aClient(() => unexpected)

      await expect(graphqlClient.run(CREATE_FOLDER, VARIABLES)).rejects.toThrow(WebApi.ProtocolError)
    })

    test.each([
      ['no answer', async () => { throw new TypeError('Failed to fetch') }, true],
      ['HTTP 503', () => answer({ status: 503 }), true],
      ['signed out for good', () => answer({ status: 401 }), false],
      ['a GraphQL error', () => graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] }), false],
      ['an unknown answer', () => graphqlAnswer({}), false]
    ])('throws a WebApi error, retryable only when it is a NetworkError, on %s', async (_, answerGraphql, retryable) => {
      const { graphqlClient } = aClient(answerGraphql, { login: 'signed-out' })
      const error = await graphqlClient.run(CREATE_FOLDER, VARIABLES).catch((error) => error)

      expect(error.name).toMatch(/^WebApi\./)
      expect(error.retryable).toBe(retryable)
    })

    test('logs an answer it does not understand as an error', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({}))

      await graphqlClient.run(CREATE_FOLDER, VARIABLES).catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({
        level: 'error',
        content: 'graphql CreateFolder: unexpected answer (no data, no errors)',
        context: { area: 'cloud' }
      }))
    })

    test('logs a rejection with its code', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] }))

      await graphqlClient.run(CREATE_FOLDER, VARIABLES).catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({
        level: 'warn',
        content: 'graphql CreateFolder: rejected with VALIDATION_ERROR'
      }))
    })

    test('logs neither the variables nor the body of the answer', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({ errors: [{ message: 'Books is taken', extensions: { code: 'VALIDATION_ERROR' } }] }))

      await graphqlClient.run(CREATE_FOLDER, VARIABLES).catch(() => {})

      store.list().forEach(({ content }) => {
        expect(content).not.toContain('Books')
        expect(content).not.toContain('root')
      })
    })
  })
})
