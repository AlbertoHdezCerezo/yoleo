import { GraphqlOperation } from '../operation.js'
import { FolderNode } from '../nodes/folder_node.js'
import { PaginatedListNode } from '../nodes/paginated_list_node.js'

/**
 * One page of every folder of the library, and only folders (SH-6), trashed
 * ones included. Input: `limit`, `offset`. Not sent by the web app: found by
 * probing.
 */
export class FoldersOperation extends GraphqlOperation {
  /** How many folders each request asks for. */
  static PAGE_SIZE = 100

  static {
    this.query('Folders')
    this.endpoint('folders', { limit: 'Int!', offset: 'Int!' })
    this.returns(PaginatedListNode.of(FolderNode))
  }
}
