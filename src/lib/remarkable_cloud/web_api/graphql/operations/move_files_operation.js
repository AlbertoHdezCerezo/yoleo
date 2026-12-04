import { GraphqlOperation } from '../operation.js'
import { MovedDocumentNode } from '../nodes/moved_document_node.js'

/**
 * Moves files: input `{ ids, newParentId }`, with `newParentId` `"root"` for
 * the top level and `"trash"` for the trash. It answers each file moved, a
 * document or a folder, in its own order; YoLeo moves one document at a time.
 *
 * The web app passes the new parent in an inline `input: { parent }`; YoLeo
 * sends the same `UpdateFileInput` as a variable, as `RenameFile` does.
 *
 * An unknown id is a `NOT_FOUND` error, but the new parent is not checked:
 * the API moves a file under a parent that does not exist, or under a
 * document, out of the user's sight. So `WebApi.Document#moveTo` checks the
 * folder first.
 */
export class MoveFilesOperation extends GraphqlOperation {
  static {
    this.mutation('MoveFiles')
    this.endpoint('updateFiles', { ids: '[String!]!', input: 'UpdateFileInput!' })
    this.variables(({ ids, newParentId }) => ({ ids, input: { parent: newParentId } }))
    this.returns([MovedDocumentNode], { union: true })
  }
}
