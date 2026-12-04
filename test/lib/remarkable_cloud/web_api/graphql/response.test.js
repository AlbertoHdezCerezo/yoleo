import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { HttpResponse } from '../../../../../src/lib/remarkable_cloud/web_api/http/response.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { GraphqlResponse } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/response.js'
import { OperationsRegistry } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import {
  answer,
  graphqlAnswer,
  jsonAnswer,
  RECORDED_OPERATIONS,
  UNAUTHENTICATED
} from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const CREATE_FOLDER = new GraphqlOperation({ name: 'CreateFolder', query: 'mutation CreateFolder { … }' })
const USER = new GraphqlOperation({ name: 'User', query: 'query User { … }', signedOutWhen: (data) => data.user === null })

const FOLDER = { createFolder: { id: 'bff16977-eb6a-44a2-adc3-9593b4796421' } }

// The GraphqlResponse of `operation` to the HTTP answer `fetchAnswer`.
const responseTo = (operation, fetchAnswer) =>
  GraphqlResponse.fromHttpResponse(operation, new HttpResponse(`graphql ${operation.name}`, fetchAnswer))

describe('GraphqlResponse', () => {
  describe('.fromHttpResponse', () => {
    test('reads the one result of the answer', async () => {
      const response = await responseTo(CREATE_FOLDER, graphqlAnswer({ data: FOLDER }))

      expect(response).toBeInstanceOf(GraphqlResponse)
      expect(response.data).toEqual(FOLDER)
    })

    test('does not read the body of an HTTP 401', async () => {
      const unread = { status: 401, url: 'https://app.remarkable.com/api/graphql', text: async () => { throw new Error('read') } }

      await expect(responseTo(CREATE_FOLDER, unread)).resolves.toEqual(expect.objectContaining({ signedOut: true }))
    })

    test.each([
      ['not JSON', answer({ body: '<html></html>' })],
      ['not a list', jsonAnswer({ data: FOLDER })],
      ['an empty list', jsonAnswer([])],
      ['more than one result', graphqlAnswer({ data: FOLDER }, { data: FOLDER })]
    ])('fails with a ProtocolError when the answer is %s', async (_, unexpected) => {
      await expect(responseTo(CREATE_FOLDER, unexpected)).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#signedOut', () => {
    test.each([
      ['HTTP 401', CREATE_FOLDER, answer({ status: 401 })],
      ['a GraphQL error UNAUTHENTICATED', CREATE_FOLDER, graphqlAnswer(UNAUTHENTICATED)],
      ['data the operation says means signed out', USER, graphqlAnswer({ data: { user: null } })],
      ['an UNAUTHENTICATED error that comes with data, as Document answers signed out', OperationsRegistry.DOCUMENT,
        graphqlAnswer(RECORDED_OPERATIONS.Document.signedOutResponse)]
    ])('is true on %s', async (_, operation, fetchAnswer) => {
      expect((await responseTo(operation, fetchAnswer)).signedOut).toBe(true)
    })

    test.each([
      ['data', USER, graphqlAnswer({ data: { user: { sub: 'auth0|account-fixture' } } })],
      ['another GraphQL error', CREATE_FOLDER, graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] })],
      ['neither data nor errors', CREATE_FOLDER, graphqlAnswer({})]
    ])('is false on %s', async (_, operation, fetchAnswer) => {
      expect((await responseTo(operation, fetchAnswer)).signedOut).toBe(false)
    })
  })

  describe('#data', () => {
    test('is the operation\'s data', async () => {
      expect((await responseTo(CREATE_FOLDER, graphqlAnswer({ data: FOLDER }))).data).toEqual(FOLDER)
    })

    test('fails with a CloudRejectedError, with its code, on a GraphQL error', async () => {
      const response = await responseTo(CREATE_FOLDER, jsonAnswer([{ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }], data: null }], { status: 400 }))

      expect(() => response.data).toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'VALIDATION_ERROR' }))
    })

    test('fails with a CloudRejectedError when a GraphQL error comes with data: the error wins', async () => {
      const response = await responseTo(CREATE_FOLDER, graphqlAnswer({ data: FOLDER, errors: [{ extensions: { code: 'NOT_FOUND' } }] }))

      expect(() => response.data).toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'NOT_FOUND' }))
    })

    test('fails with a CloudRejectedError on a GraphQL error without a code', async () => {
      const response = await responseTo(CREATE_FOLDER, graphqlAnswer({ errors: [{ message: 'went wrong' }] }))

      expect(() => response.data).toThrow(WebApi.CloudRejectedError)
    })

    test.each([
      ['neither data nor errors', graphqlAnswer({})],
      ['null data and no errors', graphqlAnswer({ data: null })],
      ['errors that are not a list', graphqlAnswer({ errors: 'UNAUTHENTICATED' })],
      ['a result that is not an object', graphqlAnswer(null)]
    ])('fails with a ProtocolError on %s', async (_, fetchAnswer) => {
      const response = await responseTo(CREATE_FOLDER, fetchAnswer)

      expect(() => response.data).toThrow(WebApi.ProtocolError)
    })
  })
})
