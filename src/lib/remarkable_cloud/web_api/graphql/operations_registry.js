import { CreateFolderOperation } from './operations/create_folder_operation.js'
import { DocumentOperation } from './operations/document_operation.js'
import { FoldersOperation } from './operations/folders_operation.js'
import { UserOperation } from './operations/user_operation.js'

/**
 * The registry of the web app's GraphQL API: its address, and every operation
 * YoLeo sends. Each operation is a class in `operations/` that declares
 * itself, its validations included; its text is generated from the nodes it
 * returns, so YoLeo asks only for the fields it reads, and only for fields
 * seen in an answer recorded in
 * `test/fixtures/remarkable_cloud/golden/web_api/operations.json` (a test
 * checks every one). Each ticket adds the operations it uses, and only those.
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

  static USER = UserOperation
  static FOLDERS = FoldersOperation
  static DOCUMENT = DocumentOperation
  static CREATE_FOLDER = CreateFolderOperation
}
