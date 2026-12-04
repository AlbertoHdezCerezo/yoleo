import { GraphqlOperation } from './operation.js'

/**
 * The registry of the web app's GraphQL API: its address, and every operation
 * YoLeo sends, with the exact text recorded in
 * `test/fixtures/remarkable_cloud/golden/web_api/operations.json`. Each ticket
 * adds the operations it uses, and only those.
 *
 * @example
 * const { user } = await graphqlClient.run(OperationsRegistry.USER)
 */
export class OperationsRegistry {
  /** Where every operation is posted. */
  static URL = 'https://app.remarkable.com/api/graphql'

  /**
   * Who is signed in: its `sub` is the account's id, and its `email`. Signed
   * out, it answers `{ user: null }` with no error.
   */
  static USER = new GraphqlOperation({
    name: 'User',
    query: `query User {
  user {
    name
    email
    familyName
    givenName
    organization
    connection
    organizationDisplayName
    subscription
    emailVerified
    tectonic
    sub
    roles
    __typename
  }
}`,
    signedOutWhen: (data) => data.user === null
  })

  /**
   * One page of every folder of the library, and only folders (SH-6), trashed
   * ones included (`parentId: "trash"`); a top-level folder has `parentId:
   * null`. Variables: `limit`, `offset`. Not sent by the web app: found by
   * probing.
   */
  static FOLDERS = new GraphqlOperation({
    name: 'Folders',
    query: `query Folders($limit: Int!, $offset: Int!) {
  folders(limit: $limit, offset: $offset) {
    nodes {
      __typename
      id
      name
      parentId
      hash
      count
      updatedAt
    }
    pageInfo {
      hasNext
      count
      offset
      __typename
    }
    __typename
  }
}`
  })

  /**
   * One document, by its `id`: `parentId` is `"trash"` in the trash and null
   * at the top level. An unknown id, a malformed id or a folder's id answers
   * `{ document: null }`, with no error.
   */
  static DOCUMENT = new GraphqlOperation({
    name: 'Document',
    query: `query Document($id: String!) {
  document(id: $id) {
    __typename
    id
    name
    type
    hash
    parentId
  }
}`
  })

  /**
   * Creates a folder: `input` is `{ name, parentId }`, with `parentId`
   * `"root"` at the top level, which the answer echoes. The API accepts a
   * parent that does not exist.
   */
  static CREATE_FOLDER = new GraphqlOperation({
    name: 'CreateFolder',
    query: `mutation CreateFolder($input: CreateFolderInput!) {
  createFolder(input: $input) {
    id
    name
    parentId
    updatedAt
    __typename
    pinned
  }
}`
  })
}
