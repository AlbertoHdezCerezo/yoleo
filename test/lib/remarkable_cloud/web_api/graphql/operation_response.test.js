import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { HttpResponse } from '../../../../../src/lib/remarkable_cloud/web_api/http/response.js'
import { OperationResponse } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_response.js'
import * as Operations from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import { BaseOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/base_operation.js'
import { DocumentNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { PaginatedListNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/paginated_list_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import {
  answer,
  FAKE_USER,
  GRAPHQL_URL,
  graphqlAnswer,
  jsonAnswer,
  RECORDED_OPERATIONS,
  UNAUTHENTICATED
} from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const { User: USER, Folders: FOLDERS, Document: DOCUMENT, CreateFolder: CREATE_FOLDER } = Operations
const CREATED = RECORDED_OPERATIONS.CreateFolder.response

// An operation whose endpoint answers a plain value.
class CompleteUploadOperation extends BaseOperation {
  static {
    this.mutation('CompleteUpload')
    this.endpoint('completeUpload', { input: 'CompleteUploadInput!' })
    this.returns(String)
  }
}

// An operation whose endpoint answers a whole number.
class DeleteFilesRecursivelyOperation extends BaseOperation {
  static {
    this.mutation('DeleteFilesRecursively')
    this.endpoint('deleteFilesRecursively', { ids: '[String!]!' })
    this.returns(Number)
  }
}

// An operation whose endpoint answers a list of documents and folders.
class UpdateFilesOperation extends BaseOperation {
  static {
    this.mutation('UpdateFiles')
    this.endpoint('updateFiles', { ids: '[String!]!', input: 'UpdateFileInput!' })
    this.returns([DocumentNode], { union: true })
  }
}

const UPDATED_DOCUMENT = { __typename: 'Document', id: 'ea3c1fb7', name: 'Dune', parentId: null }

// The OperationResponses of `operation`, sent `count` times, to the HTTP answer `fetchAnswer`.
const responsesTo = (operation, fetchAnswer, count) =>
  OperationResponse.eachFromHttpResponse(operation, new HttpResponse(`graphql ${operation.operationName}`, fetchAnswer), { count })

// The OperationResponse of `operation`, sent alone, to the HTTP answer `fetchAnswer`.
const responseTo = async (operation, fetchAnswer) => (await responsesTo(operation, fetchAnswer, 1))[0]

describe('OperationResponse', () => {
  describe('.eachFromHttpResponse', () => {
    test('reads the one result of the answer to an operation sent alone', async () => {
      const responses = await responsesTo(CREATE_FOLDER, graphqlAnswer(CREATED), 1)

      expect(responses).toHaveLength(1)
      expect(responses[0]).toBeInstanceOf(OperationResponse)
      expect(responses[0].result.id).toBe(CREATED.data.createFolder.id)
    })

    test('reads one response per operation sent, in the order of the answer', async () => {
      const { response: found, answers: { notFound } } = RECORDED_OPERATIONS.Document

      const responses = await responsesTo(DOCUMENT, graphqlAnswer(found, notFound, found), 3)

      expect(responses.map((response) => response.result?.id ?? null))
        .toEqual([found.data.document.id, null, found.data.document.id])
    })

    test('reads an HTTP 401 as signed out for every operation sent', async () => {
      const responses = await responsesTo(DOCUMENT, answer({ status: 401 }), 3)

      expect(responses.map((response) => response.signedOut)).toEqual([true, true, true])
    })

    test('reads the body once', async () => {
      let reads = 0
      const once = { status: 200, url: GRAPHQL_URL, text: async () => { reads += 1; return JSON.stringify([CREATED]) } }

      const response = await responseTo(CREATE_FOLDER, once)

      expect(response.signedOut).toBe(false)
      expect(response.result).toBeInstanceOf(FolderNode)
      expect(reads).toBe(1)
    })

    test('does not read the body of an HTTP 401', async () => {
      const unread = { status: 401, url: GRAPHQL_URL, text: async () => { throw new Error('read') } }

      await expect(responseTo(CREATE_FOLDER, unread)).resolves.toEqual(expect.objectContaining({ signedOut: true }))
    })

    test.each([
      ['not JSON', answer({ body: '<html></html>' })],
      ['not a list', jsonAnswer(CREATED)],
      ['an empty list', jsonAnswer([])],
      ['more than one result', graphqlAnswer(CREATED, CREATED)]
    ])('fails with a ProtocolError when the answer is %s', async (_, unexpected) => {
      await expect(responseTo(CREATE_FOLDER, unexpected)).rejects.toThrow(WebApi.ProtocolError)
    })

    test.each([
      ['fewer', graphqlAnswer(CREATED, CREATED)],
      ['more', graphqlAnswer(CREATED, CREATED, CREATED, CREATED)]
    ])('fails with a ProtocolError when the answer has %s results than operations sent', async (_, unexpected) => {
      await expect(responsesTo(CREATE_FOLDER, unexpected, 3)).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#signedOut', () => {
    test.each([
      ['HTTP 401', CREATE_FOLDER, answer({ status: 401 })],
      ['a GraphQL error UNAUTHENTICATED', CREATE_FOLDER, graphqlAnswer(UNAUTHENTICATED)],
      ['the recorded signed-out User, which the operation says means signed out', USER, graphqlAnswer(RECORDED_OPERATIONS.User.signedOutResponse)],
      ['the recorded signed-out Folders', FOLDERS, graphqlAnswer(RECORDED_OPERATIONS.Folders.signedOutResponse)],
      ['the recorded signed-out Document, an UNAUTHENTICATED error that comes with data', DOCUMENT,
        graphqlAnswer(RECORDED_OPERATIONS.Document.signedOutResponse)]
    ])('is true on %s', async (_, operation, fetchAnswer) => {
      expect((await responseTo(operation, fetchAnswer)).signedOut).toBe(true)
    })

    test.each([
      ['data', USER, graphqlAnswer({ data: { user: FAKE_USER } })],
      ['a document that is not in the cloud', DOCUMENT, graphqlAnswer(RECORDED_OPERATIONS.Document.answers.notFound)],
      ['another GraphQL error', CREATE_FOLDER, graphqlAnswer({ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }] })],
      ['neither data nor errors', CREATE_FOLDER, graphqlAnswer({})]
    ])('is false on %s', async (_, operation, fetchAnswer) => {
      expect((await responseTo(operation, fetchAnswer)).signedOut).toBe(false)
    })
  })

  describe('#result', () => {
    test.each([
      ['User', USER, { data: { user: FAKE_USER } }, UserNode],
      ['Folders', FOLDERS, RECORDED_OPERATIONS.Folders.response, PaginatedListNode.of(FolderNode)],
      ['Document', DOCUMENT, RECORDED_OPERATIONS.Document.response, DocumentNode],
      ['CreateFolder', CREATE_FOLDER, CREATED, FolderNode]
    ])('reads the recorded answer to %s into its node', async (_, operation, result, Node) => {
      expect((await responseTo(operation, graphqlAnswer(result))).result).toBeInstanceOf(Node)
    })

    test('is the plain value an operation returning String was answered', async () => {
      const response = await responseTo(CompleteUploadOperation, graphqlAnswer(RECORDED_OPERATIONS.CompleteUpload.response))

      expect(response.result).toBe(RECORDED_OPERATIONS.CompleteUpload.response.data.completeUpload)
    })

    test('is the whole number an operation returning Number was answered', async () => {
      const response = await responseTo(DeleteFilesRecursivelyOperation, graphqlAnswer(RECORDED_OPERATIONS.DeleteFilesRecursively.response))

      expect(response.result).toBe(RECORDED_OPERATIONS.DeleteFilesRecursively.response.data.deleteFilesRecursively)
    })

    test('is the list of nodes an operation returning a list was answered, each read into its node', async () => {
      const response = await responseTo(UpdateFilesOperation, graphqlAnswer({ data: { updateFiles: [UPDATED_DOCUMENT] } }))

      expect(response.result).toEqual([expect.any(DocumentNode)])
      expect(response.result[0]).toMatchObject({ id: 'ea3c1fb7', name: 'Dune', parentId: null })
    })

    test('is null when the operation is nullable and the field is null', async () => {
      expect((await responseTo(DOCUMENT, graphqlAnswer(RECORDED_OPERATIONS.Document.answers.notFound))).result).toBeNull()
    })

    test('fails with a CloudRejectedError, with its code, on a GraphQL error', async () => {
      const response = await responseTo(CREATE_FOLDER, jsonAnswer([{ errors: [{ extensions: { code: 'VALIDATION_ERROR' } }], data: null }], { status: 400 }))

      expect(() => response.result).toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'VALIDATION_ERROR' }))
    })

    test('fails with a CloudRejectedError when a GraphQL error comes with data: the error wins', async () => {
      const response = await responseTo(CREATE_FOLDER, graphqlAnswer({ ...CREATED, errors: [{ extensions: { code: 'NOT_FOUND' } }] }))

      expect(() => response.result).toThrow(expect.objectContaining({ name: 'WebApi.CloudRejectedError', code: 'NOT_FOUND' }))
    })

    test('fails with a CloudRejectedError on a GraphQL error without a code', async () => {
      const response = await responseTo(CREATE_FOLDER, graphqlAnswer({ errors: [{ message: 'went wrong' }] }))

      expect(() => response.result).toThrow(WebApi.CloudRejectedError)
    })

    test.each([
      ['neither data nor errors', CREATE_FOLDER, graphqlAnswer({})],
      ['null data and no errors', CREATE_FOLDER, graphqlAnswer({ data: null })],
      ['errors that are not a list', CREATE_FOLDER, graphqlAnswer({ errors: 'UNAUTHENTICATED' })],
      ['a result that is not an object', CREATE_FOLDER, graphqlAnswer(null)],
      ['a null field, when null is not a valid answer', CREATE_FOLDER, graphqlAnswer({ data: { createFolder: null } })],
      ['no field, even when null is a valid answer', DOCUMENT, graphqlAnswer({ data: {} })],
      ['a field that is not the node the operation returns', CREATE_FOLDER, graphqlAnswer({ data: { createFolder: RECORDED_OPERATIONS.Document.response.data.document } })],
      ['an empty string, for an operation returning String', CompleteUploadOperation, graphqlAnswer({ data: { completeUpload: '' } })],
      ['a value that is not a string, for an operation returning String', CompleteUploadOperation, graphqlAnswer({ data: { completeUpload: { id: 'aab7d732' } } })],
      ['a value that is not a whole number, for an operation returning Number', DeleteFilesRecursivelyOperation, graphqlAnswer({ data: { deleteFilesRecursively: '1' } })],
      ['a value that is not a list, for an operation returning a list', UpdateFilesOperation, graphqlAnswer({ data: { updateFiles: UPDATED_DOCUMENT } })],
      ['an item of another kind of the union', UpdateFilesOperation, graphqlAnswer({ data: { updateFiles: [{ ...UPDATED_DOCUMENT, __typename: 'Folder' }] } })]
    ])('fails with a ProtocolError on %s', async (_, operation, fetchAnswer) => {
      const response = await responseTo(operation, fetchAnswer)

      expect(() => response.result).toThrow(WebApi.ProtocolError)
    })
  })
})
