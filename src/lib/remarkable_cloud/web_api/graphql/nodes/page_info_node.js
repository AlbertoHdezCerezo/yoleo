import { BaseNode } from './base_node.js'

/**
 * Where one page of a paginated list is: whether more come after it, how many
 * items the list has in all, and the offset it starts at.
 *
 * @example
 * list.pageInfo.hasNext   // false on the last page
 */
export class PageInfoNode extends BaseNode {
  static typename = 'PageInfo'

  static fields = {
    hasNext: BaseNode.boolean(),
    count: BaseNode.number(),
    offset: BaseNode.number()
  }
}
