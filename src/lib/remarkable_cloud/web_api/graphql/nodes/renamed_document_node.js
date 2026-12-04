import { BaseNode } from './base_node.js'

/**
 * A document as `RenameFile` answers it: its id and its new name, the fields
 * the recorded answer has (with `hash`, which YoLeo does not read).
 *
 * @example
 * const [renamed] = await graphqlClient.run(Operations.RenameFile, { ids: [id], name })
 * renamed.name
 */
export class RenamedDocumentNode extends BaseNode {
  static {
    this.typename('Document')
    this.field('id', String)
    this.field('name', String)
  }
}
