import { GraphqlOperation } from '../operation.js'
import { FolderNode } from '../nodes/folder_node.js'

/**
 * Creates a folder: input `{ name, parentId }`, with `parentId` `"root"` at
 * the top level, which the answer echoes. The API checks neither: an empty
 * name is a generic server error, and a missing or trashed parent is
 * accepted. `WebApi.Folder#createFolder` checks both first.
 */
export class CreateFolderOperation extends GraphqlOperation {
  static {
    this.mutation('CreateFolder')
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })
    this.variables(({ name, parentId }) => ({ input: { name, parentId } }))
    this.returns(FolderNode)
  }
}
