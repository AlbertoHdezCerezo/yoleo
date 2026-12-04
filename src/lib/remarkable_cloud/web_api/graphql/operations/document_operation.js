import { GraphqlOperation } from '../operation.js'
import { DocumentNode } from '../nodes/document_node.js'

/**
 * One document, by its `id`. An unknown id, a malformed id or a folder's id
 * answers null, with no error: it is not in the cloud (DM-10).
 */
export class DocumentOperation extends GraphqlOperation {
  static {
    this.query('Document')
    this.endpoint('document', { id: 'String!' })
    this.returns(DocumentNode, { nullable: true })
  }
}
