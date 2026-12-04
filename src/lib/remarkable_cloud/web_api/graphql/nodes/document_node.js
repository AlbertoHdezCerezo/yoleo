import { BaseNode } from './base_node.js'
import { TRASH_ID } from './folder_node.js'

/**
 * A document, as the web API answers it: its `parentId` is null at the top
 * level and `"trash"` in the trash.
 *
 * @example
 * const node = await graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
 * node?.inTrash
 */
export class DocumentNode extends BaseNode {
  static typename = 'Document'

  static fields = {
    id: BaseNode.string(),
    name: BaseNode.string(),
    parentId: BaseNode.string({ nullable: true })
  }

  /** @type {boolean} whether it is in the trash */
  get inTrash () {
    return this.parentId === TRASH_ID
  }

  /** @type {string | null} the folder it is in: null at the top level and in the trash, as `BaseApi` says */
  get folderId () {
    return this.inTrash ? null : this.parentId
  }
}
