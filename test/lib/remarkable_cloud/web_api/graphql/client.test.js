import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import * as Operations from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { PaginatedListNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/paginated_list_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import {
  answer,
  FAKE_USER,
  graphqlAnswer,
  GRAPHQL_URL,
  jsonAnswer,
  LOGIN_URL,
  RECORDED_OPERATIONS,
  UNAUTHENTICATED,
  webApiClients,
  webCloudStub
} from '../../../../support/remarkable_cloud/web_cloud_stub.js'

class CreateFolder extends GraphqlOperation {
  static {
    this.mutation('CreateFolder')
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })
    this.returns(FolderNode)
  }
}

class User extends GraphqlOperation {
  static {
    this.query('User')
    this.endpoint('user')
    this.returns(UserNode)
    this.signedOutWhen((data) => data.user === null)
  }
}

const FOLDER = { createFolder: { __typename: 'Folder', id: 'bff16977-eb6a-44a2-adc3-9593b4796421', name: 'Books', parentId: 'root' } }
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

const RECORDED_DOCUMENT_NOT_FOUND = RECORDED_OPERATIONS.Document.answers.notFound

// Answers the first request signed out (as `signedOut`), and the next ones with `data`.
const signedOutOnce = (signedOut, data) => (_, count) => count === 1 ? signedOut : graphqlAnswer({ data })

describe('GraphqlClient', () => {
  describe('#httpClient', () => {
    test('is the HttpClient it sends with', () => {
      const { httpClient, graphqlClient } = webApiClients({ fetch: webCloudStub().fetch })

      expect(graphqlClient.httpClient).toBe(httpClient)
    })
  })

  describe('#run', () => {
    test('returns the operation\'s result, read into its node', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer({ data: FOLDER }))

      const folder = await graphqlClient.run(CreateFolder, VARIABLES)

      expect(folder).toBeInstanceOf(FolderNode)
      expect(folder.id).toBe(FOLDER.createFolder.id)
    })

    test('returns null when the operation is nullable and the API answers null', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer(RECORDED_DOCUMENT_NOT_FOUND))

      await expect(graphqlClient.run(Operations.Document, { id: 'unknown' })).resolves.toBeNull()
    })

    test('posts the operation alone in a JSON array, with the browser\'s web session', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer({ data: FOLDER }))

      await graphqlClient.run(CreateFolder, VARIABLES)

      expect(requests).toEqual([expect.objectContaining({
        url: GRAPHQL_URL,
        method: 'POST',
        credentials: 'include',
        body: CreateFolder.bodyFor(VARIABLES)
      })])
    })

    test('fails with a NetworkError when there is no answer', async () => {
      const { graphqlClient } = aClient(async () => { throw new TypeError('Failed to fetch') })

      await expect(graphqlClient.run(CreateFolder, VARIABLES)).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with a NetworkError on HTTP 5xx', async () => {
      const { graphqlClient } = aClient(() => jsonAnswer({ errors: [] }, { status: 503 }))

      await expect(graphqlClient.run(CreateFolder, VARIABLES)).rejects.toThrow(WebApi.NetworkError)
    })

    test.each([
      ['HTTP 401', answer({ status: 401 })],
      ['a GraphQL error UNAUTHENTICATED', graphqlAnswer(UNAUTHENTICATED)]
    ])('renews the web session on %s and sends the operation again', async (_, signedOut) => {
      const { graphqlClient, requests } = aClient(signedOutOnce(signedOut, FOLDER))

      await expect(graphqlClient.run(CreateFolder, VARIABLES)).resolves.toMatchObject({ id: FOLDER.createFolder.id })
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests)).toHaveLength(2)
    })

    test('renews the web session when the operation\'s data says it is signed out', async () => {
      const { graphqlClient, requests } = aClient(signedOutOnce(graphqlAnswer({ data: { user: null } }), { user: FAKE_USER }))

      await expect(graphqlClient.run(User)).resolves.toMatchObject({ sub: FAKE_USER.sub })
      expect(loginRequests(requests)).toHaveLength(1)
    })

    test('fails with an AccessLostError, sending the operation only once more, when still signed out after renewing', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer(UNAUTHENTICATED), { login: 'renews-without-signing-in' })

      await expect(graphqlClient.run(CreateFolder, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests)).toHaveLength(2)
    })

    test('fails with an AccessLostError when the web session cannot be renewed', async () => {
      const { graphqlClient, requests } = aClient(() => answer({ status: 401 }), { login: 'signed-out' })

      await expect(graphqlClient.run(CreateFolder, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      expect(graphqlRequests(requests)).toHaveLength(1)
    })

    test('renews once for operations that find YoLeo signed out at the same moment', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })

      await Promise.all([graphqlClient.run(User), graphqlClient.run(User), graphqlClient.run(User)])

      expect(loginRequests(cloud.requests)).toHaveLength(1)
      expect(graphqlRequests(cloud.requests)).toHaveLength(6)
    })

    test('fails with a CloudRejectedError, with its code, on another GraphQL error', async () => {
      const tooLarge = { errors: [{ message: 'File size 209715201 exceeds maximum allowed size', extensions: { code: 'VALIDATION_ERROR' } }], data: null }
      const { graphqlClient } = aClient(() => jsonAnswer([tooLarge], { status: 400 }))

      await expect(graphqlClient.run(CreateFolder, VARIABLES))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'VALIDATION_ERROR' }))
    })

    test.each([
      ['HTTP 404', answer({ status: 404, body: 'Not found' })],
      ['an answer that is not JSON', answer({ body: '<html></html>' })],
      ['an answer with no data and no errors', graphqlAnswer({})],
      ['an answer that is not the node the operation returns', graphqlAnswer({ data: { createFolder: { id: 'no typename' } } })]
    ])('fails with a ProtocolError on %s', async (_, unexpected) => {
      const { graphqlClient } = aClient(() => unexpected)

      await expect(graphqlClient.run(CreateFolder, VARIABLES)).rejects.toThrow(WebApi.ProtocolError)
    })

    test.each([
      ['no answer', async () => { throw new TypeError('Failed to fetch') }, true],
      ['HTTP 503', () => answer({ status: 503 }), true],
      ['signed out for good', () => answer({ status: 401 }), false],
      ['a GraphQL error', () => graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] }), false],
      ['an unknown answer', () => graphqlAnswer({}), false]
    ])('throws a WebApi error, retryable only when it is a NetworkError, on %s', async (_, answerGraphql, retryable) => {
      const { graphqlClient } = aClient(answerGraphql, { login: 'signed-out' })
      const error = await graphqlClient.run(CreateFolder, VARIABLES).catch((error) => error)

      expect(error.name).toMatch(/^WebApi\./)
      expect(error.retryable).toBe(retryable)
    })

    test('logs an answer it does not understand as an error', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({}))

      await graphqlClient.run(CreateFolder, VARIABLES).catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({
        level: 'error',
        content: 'graphql CreateFolder: unexpected answer (no data, no errors)',
        context: { area: 'cloud' }
      }))
    })

    test('logs a rejection with its code', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] }))

      await graphqlClient.run(CreateFolder, VARIABLES).catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({
        level: 'warn',
        content: 'graphql CreateFolder: rejected with VALIDATION_ERROR'
      }))
    })

    test('logs neither the input nor the body of the answer', async () => {
      const { graphqlClient, store } = aClient(() => graphqlAnswer({ errors: [{ message: 'Books is taken', extensions: { code: 'VALIDATION_ERROR' } }] }))

      await graphqlClient.run(CreateFolder, VARIABLES).catch(() => {})

      store.list().forEach(({ content }) => {
        expect(content).not.toContain('Books')
        expect(content).not.toContain('root')
      })
    })
  })

  describe('#runEach', () => {
    const { response: FOUND, answers: { notFound: NOT_FOUND }, signedOutResponse: DOCUMENT_SIGNED_OUT } = RECORDED_OPERATIONS.Document
    const FOUND_ID = FOUND.data.document.id
    const INPUTS = [{ id: FOUND_ID }, { id: 'unknown' }, { id: FOUND_ID }]

    test('returns one result per input, in the order of the inputs, null where the nullable operation answers null', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer(FOUND, NOT_FOUND, FOUND))

      const nodes = await graphqlClient.runEach(Operations.Document, INPUTS)

      expect(nodes.map((node) => node?.id ?? null)).toEqual([FOUND_ID, null, FOUND_ID])
    })

    test('sends the operation once per input, all in one request', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer(FOUND, NOT_FOUND, FOUND))

      await graphqlClient.runEach(Operations.Document, INPUTS)

      expect(requests).toEqual([expect.objectContaining({ url: GRAPHQL_URL, method: 'POST', body: Operations.Document.bodyFor(...INPUTS) })])
    })

    test('fails with a CloudRejectedError when any answer is a GraphQL error', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer(FOUND, { errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] }, FOUND))

      await expect(graphqlClient.runEach(Operations.Document, INPUTS))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'VALIDATION_ERROR' }))
    })

    test('fails with a ProtocolError when an answer is null and the operation is not nullable', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer({ data: FOLDER }, { data: { createFolder: null } }))

      await expect(graphqlClient.runEach(CreateFolder, [VARIABLES, VARIABLES])).rejects.toThrow(WebApi.ProtocolError)
    })

    test('fails with a ProtocolError when there is not one answer per input', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer(FOUND, FOUND))

      await expect(graphqlClient.runEach(Operations.Document, INPUTS)).rejects.toThrow(WebApi.ProtocolError)
    })

    test('renews the web session when any answer is signed out, though it comes with data, and sends the whole request again', async () => {
      const { graphqlClient, requests } = aClient((_, count) => count === 1
        ? graphqlAnswer(FOUND, DOCUMENT_SIGNED_OUT, FOUND)
        : graphqlAnswer(FOUND, NOT_FOUND, FOUND))

      const nodes = await graphqlClient.runEach(Operations.Document, INPUTS)

      expect(nodes.map((node) => node?.id ?? null)).toEqual([FOUND_ID, null, FOUND_ID])
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests).map(({ body }) => body))
        .toEqual([Operations.Document.bodyFor(...INPUTS), Operations.Document.bodyFor(...INPUTS)])
    })

    test('fails with an AccessLostError, sending the request only once more, when still signed out after renewing', async () => {
      const { graphqlClient, requests } = aClient(() => graphqlAnswer(FOUND, DOCUMENT_SIGNED_OUT, FOUND), { login: 'renews-without-signing-in' })

      await expect(graphqlClient.runEach(Operations.Document, INPUTS))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
      expect(loginRequests(requests)).toHaveLength(1)
      expect(graphqlRequests(requests)).toHaveLength(2)
    })
  })

  describe('#runAllPages', () => {
    const library = Array.from({ length: 250 }, (_, n) => ({ id: `folder-${n}`, type: 'folder', name: `Folder ${n}`, parentId: null }))

    test('runs the operation page after page until the last, and returns every page', async () => {
      const cloud = webCloudStub({ library })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })

      const lists = await graphqlClient.runAllPages(Operations.Folders, { limit: 100 })

      lists.forEach((list) => expect(list).toBeInstanceOf(PaginatedListNode))
      expect(lists.map(({ nodes }) => nodes.length)).toEqual([100, 100, 50])
      expect(cloud.requests.map(({ body }) => JSON.parse(body)[0].variables)).toEqual([
        { limit: 100, offset: 0 },
        { limit: 100, offset: 100 },
        { limit: 100, offset: 200 }
      ])
    })

    test('is one page when the first is the last', async () => {
      const cloud = webCloudStub({ library: library.slice(0, 3) })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })

      expect(await graphqlClient.runAllPages(Operations.Folders, { limit: 100 })).toHaveLength(1)
    })

    // A Folders answer holding `folders`, with this page info.
    const aFoldersPage = (folders, pageInfo) => graphqlAnswer({
      data: {
        folders: {
          __typename: 'PaginatedFolders',
          nodes: folders.map(({ id, name, parentId }) => ({ __typename: 'Folder', id, name, parentId })),
          pageInfo: { __typename: 'PageInfo', offset: 0, ...pageInfo }
        }
      }
    })
    const offsetsSent = (requests) => requests.map(({ body }) => JSON.parse(body)[0].variables.offset)

    test('counts each offset from the one sent, whatever offset the answer gives', async () => {
      const { graphqlClient, requests } = aClient(({ body }) => {
        const { offset } = JSON.parse(body)[0].variables
        return aFoldersPage(library.slice(offset, offset + 100), { offset: 0, hasNext: offset + 100 < library.length })
      })

      const lists = await graphqlClient.runAllPages(Operations.Folders, { limit: 100 })

      expect(lists.map(({ nodes }) => nodes.length)).toEqual([100, 100, 50])
      expect(offsetsSent(requests)).toEqual([0, 100, 200])
    })

    test('stops at a page with no items, even when it says more come after it', async () => {
      const { graphqlClient, requests } = aClient(({ body }) => {
        const { offset } = JSON.parse(body)[0].variables
        return aFoldersPage(library.slice(offset, offset + 100), { hasNext: true })
      })

      expect(await graphqlClient.runAllPages(Operations.Folders, { limit: 100 })).toHaveLength(4)
      expect(offsetsSent(requests)).toEqual([0, 100, 200, 300])
    })

    test('fails with a ProtocolError, asking no further, when a page repeats the one before', async () => {
      const { graphqlClient, requests, store } = aClient(() => aFoldersPage(library.slice(0, 100), { hasNext: true }))

      await expect(graphqlClient.runAllPages(Operations.Folders, { limit: 100 })).rejects.toThrow(WebApi.ProtocolError)
      expect(offsetsSent(requests)).toEqual([0, 100])
      expect(store.list().map(({ level }) => level)).toContain('error')
    })

    test('fails with what a page fails with', async () => {
      const { graphqlClient } = aClient(() => graphqlAnswer({ data: { folders: null } }))

      await expect(graphqlClient.runAllPages(Operations.Folders, { limit: 100 })).rejects.toThrow(WebApi.ProtocolError)
    })
  })
})
