import { GraphqlOperation } from '../operation.js'
import { RenamedDocumentNode } from '../nodes/renamed_document_node.js'

/**
 * Renames files: input `{ ids, name }`. It answers each file renamed, a
 * document or a folder, in its own order; YoLeo renames one document at a
 * time. An unknown id is a `NOT_FOUND` error, and an empty name a generic
 * server error (HTTP 500), so `WebApi.Document#rename` checks the name first.
 */
export class RenameFileOperation extends GraphqlOperation {
  static {
    this.mutation('RenameFile')
    this.endpoint('updateFiles', { ids: '[String!]!', input: 'UpdateFileInput!' })
    this.variables(({ ids, name }) => ({ ids, input: { name } }))
    this.returns([RenamedDocumentNode], { union: true })
  }
}
