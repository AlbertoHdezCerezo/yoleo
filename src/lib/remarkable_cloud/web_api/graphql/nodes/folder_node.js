import { BaseNode } from './base_node.js'

/** The web API's id for the top level in writes; reads give top-level items `parentId` null. */
export const TOP_LEVEL_ID = 'root'

/** The web API's parent id for items in the trash. */
export const TRASH_ID = 'trash'

/**
 * A folder, as the web API answers it. Its `parentId` is null at the top
 * level in reads, `"root"` in `CreateFolder`'s answer, and `"trash"` in the
 * trash; a folder inside a trashed folder keeps its own parent.
 *
 * @example
 * const folders = FolderNode.outsideTrash(list.nodes)
 * folders[0].isAtTopLevel
 */
export class FolderNode extends BaseNode {
  static typename = 'Folder'

  static fields = {
    id: BaseNode.string(),
    name: BaseNode.string(),
    parentId: BaseNode.string({ nullable: true })
  }

  /**
   * The folders that are neither in the trash nor under a trashed folder.
   *
   * @param {FolderNode[]} nodes every folder of the library
   * @returns {FolderNode[]}
   */
  static outsideTrash (nodes) {
    const byId = new Map(nodes.map((node) => [node.id, node]))
    const inTrash = (node) => node.isInTrash || (byId.has(node.parentId) && inTrash(byId.get(node.parentId)))

    return nodes.filter((node) => !inTrash(node))
  }

  /** @type {boolean} whether it is at the top level: its parent is null or `"root"` */
  get isAtTopLevel () {
    return this.parentId === null || this.parentId === TOP_LEVEL_ID
  }

  /** @type {boolean} whether its parent is the trash; a folder under a trashed folder is not */
  get isInTrash () {
    return this.parentId === TRASH_ID
  }
}
