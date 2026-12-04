import { BaseNode } from './base_node.js'

/**
 * A document, as the web API answers it. Its `parentId` is as the API sends
 * it: null at the top level, `"trash"` in the trash. What that means is
 * `WebApi.Document`'s to say.
 *
 * @example
 * const node = await graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
 * node?.parentId
 */
export class DocumentNode extends BaseNode {
  static {
    this.typename('Document')
    this.field('id', String)
    this.field('name', String)
    this.field('parentId', String, { nullable: true })
  }
}
