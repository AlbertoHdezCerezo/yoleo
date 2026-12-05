import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import * as Operations from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import {
  answer,
  answeringWith,
  FAKE_USER,
  graphqlAnswer,
  GRAPHQL_URL,
  operationsSent,
  RECORDED_USER,
  webApiClients,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

// The web API's clients and logger, answering with `cloud.fetch`: what `fetchSignedIn` needs.
const dependenciesFor = (cloud) => webApiClients({ fetch: cloud.fetch })
const aGraphqlClient = (cloud) => dependenciesFor(cloud).graphqlClient
const aFileSystem = (cloud) => new WebApi.FileSystem(dependenciesFor(cloud))

// Answers the GraphQL requests with `graphql`, and the login as `webCloudStub` does.
function aCloudAnswering (graphql, { login = 'renews' } = {}) {
  const cloud = webCloudStub({ login })
  return { fetch: async (url, init) => url === GRAPHQL_URL ? graphql() : cloud.fetch(url, init) }
}

describe('Account', () => {
  describe('.name', () => {
    test('is WebApi.Account', () => {
      expect(WebApi.Account.name).toBe('WebApi.Account')
    })
  })

  describe('constructor', () => {
    test('keeps its id, e-mail address and file system', () => {
      const fileSystem = aFileSystem(webCloudStub())
      const account = new WebApi.Account({ id: FAKE_USER.sub, email: FAKE_USER.email, fileSystem, graphqlClient: aGraphqlClient(webCloudStub()) })

      expect(account.id).toBe(FAKE_USER.sub)
      expect(account.email).toBe(FAKE_USER.email)
      expect(account.fileSystem).toBe(fileSystem)
    })

    test('refuses an empty id', () => {
      expect(() => new WebApi.Account({ id: '', email: FAKE_USER.email, fileSystem: aFileSystem(webCloudStub()), graphqlClient: aGraphqlClient(webCloudStub()) }))
        .toThrow(WebApi.ArgumentError)
    })
  })

  describe('.fetchSignedIn', () => {
    test('is the signed-in account: its id is the user\'s sub', async () => {
      const account = await WebApi.Account.fetchSignedIn(dependenciesFor(webCloudStub()))

      expect(account).toBeInstanceOf(WebApi.Account)
      expect(account.id).toBe(FAKE_USER.sub)
      expect(account.email).toBe(FAKE_USER.email)
      expect(account.fileSystem).toBeInstanceOf(WebApi.FileSystem)
    })

    test('sends the User query, with the recorded variables', async () => {
      const cloud = webCloudStub()

      await WebApi.Account.fetchSignedIn(dependenciesFor(cloud))

      expect(JSON.parse(cloud.requests[0].body)).toEqual([
        { operationName: 'User', variables: RECORDED_USER.variables, query: Operations.User.text }
      ])
    })

    test('renews the web session when nobody is signed in, and asks again', async () => {
      const account = await WebApi.Account.fetchSignedIn(dependenciesFor(webCloudStub({ signedIn: false })))

      expect(account.id).toBe(FAKE_USER.sub)
    })

    test('fails with an AccessLostError, signed out, when nobody is signed in after renewing', async () => {
      const dependencies = dependenciesFor(webCloudStub({ signedIn: false, login: 'renews-without-signing-in' }))

      await expect(WebApi.Account.fetchSignedIn(dependencies))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
    })

    test.each([
      ['no sub', { ...FAKE_USER, sub: undefined }],
      ['no e-mail address', { ...FAKE_USER, email: '' }]
    ])('fails with a ProtocolError when the user has %s', async (_, user) => {
      const dependencies = dependenciesFor(aCloudAnswering(() => graphqlAnswer({ data: { user } })))

      await expect(WebApi.Account.fetchSignedIn(dependencies)).rejects.toThrow(WebApi.ProtocolError)
    })

    test('fails with a ProtocolError when the answer has no user at all', async () => {
      const dependencies = dependenciesFor(aCloudAnswering(() => graphqlAnswer({ data: {} })))

      await expect(WebApi.Account.fetchSignedIn(dependencies)).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#checkConnectivity', () => {
    // Another reMarkable account, signed in to the same browser.
    const ANOTHER_USER = { ...FAKE_USER, sub: 'auth0|another-account-fixture', email: 'another-account-fixture@example.com' }
    const PAGE_INFO = { hasNext: false, count: 0, offset: 0, __typename: 'PageInfo' }

    // The account YoLeo connected, reaching `cloud`, and the store of its logs.
    function anAccountOn (cloud) {
      const { graphqlClient, logger, store } = webApiClients({ fetch: cloud.fetch })
      const fileSystem = new WebApi.FileSystem({ graphqlClient, logger })
      const account = new WebApi.Account({ id: FAKE_USER.sub, email: FAKE_USER.email, fileSystem, graphqlClient, logger })
      return { account, store }
    }

    // The cloud, answering the operation `operationName` with `answerIt` instead: a 5xx, or no answer at all.
    function failingAt (cloud, operationName, answerIt) {
      const fetch = async (url, init) => {
        if (url !== GRAPHQL_URL || JSON.parse(init.body)[0].operationName !== operationName) return cloud.fetch(url, init)

        cloud.requests.push({ url, ...init })
        return answerIt()
      }
      return { ...cloud, fetch }
    }

    const variablesSent = (requests) => requests
      .filter(({ url }) => url === GRAPHQL_URL)
      .map(({ body }) => JSON.parse(body)[0].variables)
    const levelsLogged = (store) => store.list().map(({ level }) => level)
    const loggedText = (store) => JSON.stringify(store.list().map(({ content, context }) => ({ content, context })))

    test('resolves while YoLeo reaches the account and understands the cloud', async () => {
      const { account } = anAccountOn(webCloudStub())

      await expect(account.checkConnectivity()).resolves.toBeUndefined()
    })

    test('sends User, LibraryGeneration and Folders for one folder, and nothing else', async () => {
      const cloud = webCloudStub({ library: [{ id: 'folder-id-fixture', type: 'folder', name: 'Books', parentId: null }] })

      await anAccountOn(cloud).account.checkConnectivity()

      expect(cloud.requests.map(({ url }) => url)).toEqual([GRAPHQL_URL, GRAPHQL_URL, GRAPHQL_URL])
      expect(operationsSent(cloud.requests)).toEqual(['User', 'LibraryGeneration', 'Folders'])
      expect(variablesSent(cloud.requests).slice(1)).toEqual([{ limit: 1 }, { limit: 1, offset: 0 }])
    })

    test('logs no e-mail address when all is well', async () => {
      const { account, store } = anAccountOn(webCloudStub())

      await account.checkConnectivity()

      expect(loggedText(store)).not.toContain(FAKE_USER.email)
    })

    test('renews the web session when it ran out', async () => {
      const { account } = anAccountOn(webCloudStub({ signedIn: false }))

      await expect(account.checkConnectivity()).resolves.toBeUndefined()
    })

    describe('signed in to another account', () => {
      const anotherAccountsCloud = () => answeringWith(webCloudStub(), 'User', { data: { user: ANOTHER_USER } })

      test('fails with an AccessLostError, another account, and reads nothing after User', async () => {
        const cloud = anotherAccountsCloud()

        await expect(anAccountOn(cloud).account.checkConnectivity())
          .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'another-account' }))
        expect(operationsSent(cloud.requests)).toEqual(['User'])
      })

      test('logs a warning without either account\'s id or e-mail address', async () => {
        const { account, store } = anAccountOn(anotherAccountsCloud())

        await expect(account.checkConnectivity()).rejects.toThrow(WebApi.AccessLostError)

        expect(levelsLogged(store)).toContain('warn')
        const text = loggedText(store)
        expect(text).not.toContain(ANOTHER_USER.sub)
        expect(text).not.toContain(ANOTHER_USER.email)
        expect(text).not.toContain(FAKE_USER.email)
      })
    })

    test.each(['signed-out', 'renews-without-signing-in'])(
      'fails with an AccessLostError, signed out, when the web session cannot be renewed (login: %s)',
      async (login) => {
        const { account } = anAccountOn(webCloudStub({ signedIn: false, login }))

        await expect(account.checkConnectivity())
          .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      }
    )

    test.each([
      ['User', 'an answer that is not JSON', () => answer({ body: '<html></html>' })],
      ['LibraryGeneration', 'no generation', () => graphqlAnswer({ data: { files: { __typename: 'PaginatedFiles' } } })],
      ['LibraryGeneration', 'a string generation', () => graphqlAnswer({ data: { files: { generation: '1796373422233542', __typename: 'PaginatedFiles' } } })],
      ['Folders', 'no page info', () => graphqlAnswer({ data: { folders: { nodes: [], __typename: 'PaginatedFolders' } } })],
      ['Folders', 'no folders list', () => graphqlAnswer({ data: { folders: { pageInfo: PAGE_INFO, __typename: 'PaginatedFolders' } } })]
    ])('fails with a ProtocolError when %s answers with %s', async (operationName, _, answerIt) => {
      const { account } = anAccountOn(failingAt(webCloudStub(), operationName, answerIt))

      await expect(account.checkConnectivity()).rejects.toThrow(WebApi.ProtocolError)
    })

    test('stops at the first answer it does not understand', async () => {
      const cloud = failingAt(webCloudStub(), 'LibraryGeneration', () => graphqlAnswer({ data: { files: null } }))

      await expect(anAccountOn(cloud).account.checkConnectivity()).rejects.toThrow(WebApi.ProtocolError)
      expect(operationsSent(cloud.requests)).toEqual(['User', 'LibraryGeneration'])
    })

    test.each(['User', 'LibraryGeneration', 'Folders'].flatMap((operationName) => [
      [operationName, 'HTTP 503', () => answer({ status: 503 })],
      [operationName, 'no answer', () => Promise.reject(new TypeError('Failed to fetch'))]
    ]))('fails with a NetworkError when %s gets %s', async (operationName, _, answerIt) => {
      const { account } = anAccountOn(failingAt(webCloudStub(), operationName, answerIt))

      await expect(account.checkConnectivity()).rejects.toThrow(WebApi.NetworkError)
    })
  })
})
