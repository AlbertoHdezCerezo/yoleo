import { GraphqlOperation } from '../operation.js'
import { FolderNode } from '../nodes/folder_node.js'

/**
 * Creates a folder: input `{ name, parentId }`, with `parentId` `"root"` at
 * the top level, which the answer echoes.
 */
export class CreateFolderOperation extends GraphqlOperation {
  static {
    this.mutation('CreateFolder')
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })
    this.variables(({ name, parentId }) => ({ input: { name, parentId } }))
    this.returns(FolderNode)
    // The API answers an empty name with a generic server error.
    this.validatesPresenceOf('name')
    // The API creates under any parent, even a missing or trashed one.
    this.validatesExistingFolder('parentId')
    this.validatesResultMatches('name', 'parentId')
  }
}
