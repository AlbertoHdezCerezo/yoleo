import { GraphqlOperation } from './operation.js'
import { DocumentNode } from './nodes/document_node.js'
import { FolderNode } from './nodes/folder_node.js'
import { PaginatedListNode } from './nodes/paginated_list_node.js'
import { UserNode } from './nodes/user_node.js'
import { validatesExistingFolder } from './validations/validates_existing_folder.js'
import { validatesPresenceOf } from './validations/validates_presence_of.js'
import { validatesResultMatches } from './validations/validates_result_matches.js'

/** How many folders each `Folders` request asks for. */
export const FOLDERS_PAGE_SIZE = 100

/**
 * The registry of the web app's GraphQL API: its address, and every operation
 * YoLeo sends, each a declaration. Its text is generated from the nodes it
 * returns, so YoLeo asks only for the fields it reads, and only for fields
 * seen in an answer recorded in
 * `test/fixtures/remarkable_cloud/golden/web_api/operations.json`; a test
 * checks every one of them. Each ticket adds the operations it uses, and only
 * those.
 *
 * Validations run before an operation is sent, and nothing is sent when one
 * fails. `validatesExistingFolder` sends `Folders` first (one request per 100
 * folders).
 *
 * @example
 * const user = await graphqlClient.run(OperationsRegistry.USER)
 */
export class OperationsRegistry {
  /** Where every operation is posted. */
  static URL = 'https://app.remarkable.com/api/graphql'

  /** Who is signed in. Signed out, it answers `{ user: null }` with no error. */
  static USER = GraphqlOperation.query('User', {
    field: 'user',
    returns: UserNode,
    signedOutWhen: (data) => data.user === null
  })

  /**
   * One page of every folder of the library, and only folders (SH-6), trashed
   * ones included. Input: `limit`, `offset`. Not sent by the web app: found
   * by probing.
   */
  static FOLDERS = GraphqlOperation.query('Folders', {
    field: 'folders',
    arguments: { limit: 'Int!', offset: 'Int!' },
    returns: PaginatedListNode.of(FolderNode)
  })

  /**
   * One document, by its `id`. An unknown id, a malformed id or a folder's id
   * answers null, with no error: it is not in the cloud (DM-10).
   */
  static DOCUMENT = GraphqlOperation.query('Document', {
    field: 'document',
    arguments: { id: 'String!' },
    returns: DocumentNode,
    nullable: true
  })

  /**
   * Creates a folder: input `{ name, parentId }`, with `parentId` `"root"` at
   * the top level, which the answer echoes.
   */
  static CREATE_FOLDER = GraphqlOperation.mutation('CreateFolder', {
    field: 'createFolder',
    arguments: { input: 'CreateFolderInput!' },
    variables: ({ name, parentId }) => ({ input: { name, parentId } }),
    returns: FolderNode,
    validations: [
      // The API answers an empty name with a generic server error.
      validatesPresenceOf('name'),
      // The API creates under any parent, even a missing or trashed one.
      validatesExistingFolder('parentId')
    ],
    resultValidations: [validatesResultMatches('name', 'parentId')]
  })
}
