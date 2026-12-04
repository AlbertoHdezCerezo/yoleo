import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { OperationsRegistry } from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import {
  answer,
  FAKE_USER,
  graphqlAnswer,
  GRAPHQL_URL,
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
        { operationName: 'User', variables: RECORDED_USER.variables, query: OperationsRegistry.USER.text }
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
    const anAccount = (cloud) => new WebApi.Account({
      id: FAKE_USER.sub,
      email: FAKE_USER.email,
      fileSystem: aFileSystem(cloud),
      graphqlClient: aGraphqlClient(cloud)
    })

    test('resolves while YoLeo reaches the account', async () => {
      await expect(anAccount(webCloudStub()).checkConnectivity()).resolves.toBeUndefined()
    })

    test('renews the web session when it ran out', async () => {
      await expect(anAccount(webCloudStub({ signedIn: false })).checkConnectivity()).resolves.toBeUndefined()
    })

    test('fails with a NetworkError when the API does not answer', async () => {
      const account = anAccount(aCloudAnswering(() => answer({ status: 503 })))

      await expect(account.checkConnectivity()).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with an AccessLostError when the web session cannot be renewed', async () => {
      const account = anAccount(webCloudStub({ signedIn: false, login: 'signed-out' }))

      await expect(account.checkConnectivity()).rejects.toThrow(WebApi.AccessLostError)
    })

    test('fails with a ProtocolError on an answer YoLeo does not understand', async () => {
      const account = anAccount(aCloudAnswering(() => answer({ body: '<html></html>' })))

      await expect(account.checkConnectivity()).rejects.toThrow(WebApi.ProtocolError)
    })
  })
})
