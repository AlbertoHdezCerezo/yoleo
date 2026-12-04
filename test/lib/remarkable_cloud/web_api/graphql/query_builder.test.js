import { queryText } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/query_builder.js'
import { DocumentNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { PaginatedListNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/paginated_list_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'

describe('queryText', () => {
  test('writes a query without arguments, selecting the node\'s __typename and fields', () => {
    expect(queryText({ type: 'query', name: 'User', endpoint: 'user', arguments: {}, returns: UserNode }))
      .toBe('query User { user { __typename sub email } }')
  })

  test('writes the variables and passes them to the endpoint', () => {
    expect(queryText({ type: 'query', name: 'Document', endpoint: 'document', arguments: { id: 'String!' }, returns: DocumentNode }))
      .toBe('query Document($id: String!) { document(id: $id) { __typename id name parentId } }')
  })

  test('nests the selection of a list\'s items and of a nested node, without __typename for a list whose kind is not checked', () => {
    const text = queryText({
      type: 'query',
      name: 'Folders',
      endpoint: 'folders',
      arguments: { limit: 'Int!', offset: 'Int!' },
      returns: PaginatedListNode.of(FolderNode)
    })

    expect(text).toBe(
      'query Folders($limit: Int!, $offset: Int!) { folders(limit: $limit, offset: $offset) ' +
      '{ nodes { __typename id name parentId } pageInfo { __typename hasNext } } }'
    )
  })

  test('writes a mutation', () => {
    expect(queryText({ type: 'mutation', name: 'CreateFolder', endpoint: 'createFolder', arguments: { input: 'CreateFolderInput!' }, returns: FolderNode }))
      .toBe('mutation CreateFolder($input: CreateFolderInput!) { createFolder(input: $input) { __typename id name parentId } }')
  })

  test('writes no selection for an endpoint that answers a plain value', () => {
    expect(queryText({ type: 'mutation', name: 'CompleteUpload', endpoint: 'completeUpload', arguments: { input: 'CompleteUploadInput!' }, returns: String }))
      .toBe('mutation CompleteUpload($input: CompleteUploadInput!) { completeUpload(input: $input) }')
    expect(queryText({ type: 'mutation', name: 'DeleteFilesRecursively', endpoint: 'deleteFilesRecursively', arguments: { ids: '[String!]!' }, returns: Number }))
      .toBe('mutation DeleteFilesRecursively($ids: [String!]!) { deleteFilesRecursively(ids: $ids) }')
  })

  test('selects a list\'s items like a node', () => {
    expect(queryText({ type: 'query', name: 'Documents', endpoint: 'documents', arguments: {}, returns: [DocumentNode] }))
      .toBe('query Documents { documents { __typename id name parentId } }')
  })

  test('selects the fields in an inline fragment on the node\'s typename when the endpoint answers a union', () => {
    const text = queryText({
      type: 'mutation',
      name: 'RenameFile',
      endpoint: 'updateFiles',
      arguments: { ids: '[String!]!', input: 'UpdateFileInput!' },
      returns: [DocumentNode],
      union: true
    })

    expect(text).toBe(
      'mutation RenameFile($ids: [String!]!, $input: UpdateFileInput!) { updateFiles(ids: $ids, input: $input) ' +
      '{ __typename ... on Document { id name parentId } } }'
    )
  })
})
