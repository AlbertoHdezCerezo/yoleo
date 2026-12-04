import { BaseNode } from './base_node.js'

/**
 * A document as `MoveFiles` answers it: its id and its new parent, the only
 * fields the recorded answer has. The parent is as the API sends it: a
 * folder's id, `"trash"` in the trash, and `"root"` or null at the top level.
 * What that means is `WebApi.Document`'s to say.
 *
 * @example
 * const [moved] = await graphqlClient.run(Operations.MoveFiles, { ids: [id], newParentId })
 * moved.parentId
 */
export class MovedDocumentNode extends BaseNode {
  static {
    this.typename('Document')
    this.field('id', String)
    this.field('parentId', String, { nullable: true })
  }
}
