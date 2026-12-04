import { BaseNode } from './base_node.js'

/**
 * The library's generation: one number for the whole library, which grows
 * with every change from any client. It comes with a page of the `files`
 * list (`PaginatedFiles`), of which YoLeo reads only the generation, never an
 * item (SH-6).
 *
 * @example
 * const { generation } = await graphqlClient.run(OperationsRegistry.LIBRARY_GENERATION, { limit: 1 })
 * generation   // 1796373422233542
 */
export class LibraryGenerationNode extends BaseNode {
  static {
    this.typename('PaginatedFiles')
    this.field('generation', Number)
  }
}
