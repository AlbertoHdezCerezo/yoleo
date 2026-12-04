import { BaseNode } from './base_node.js'

/**
 * Where one page of a paginated list is: whether more pages come after it,
 * the only part YoLeo reads (the API also sends `count` and `offset`).
 *
 * @example
 * list.pageInfo.hasNext   // false on the last page
 */
export class PageInfoNode extends BaseNode {
  static {
    this.typename('PageInfo')
    this.field('hasNext', Boolean)
  }
}
