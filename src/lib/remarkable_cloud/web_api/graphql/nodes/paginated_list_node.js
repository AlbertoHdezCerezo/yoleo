import { BaseNode } from './base_node.js'
import { PageInfoNode } from './page_info_node.js'

/** One list class per kind of item, so an item kind always gives the same class. */
const listClasses = new Map()

/**
 * One page of a paginated list of the web API (`PaginatedFolders`): its
 * `nodes`, and where the page is (`pageInfo`). Its kind is not checked: each
 * list has its own typename, and `PaginatedListNode.of(Item)` is enough to
 * read any of them.
 *
 * @example
 * this.returns(PaginatedListNode.of(FolderNode))   // in FoldersOperation's static block
 * const lists = await graphqlClient.runAllPages(OperationsRegistry.FOLDERS, { limit: 100 })
 * lists.flatMap((list) => list.nodes)
 */
export class PaginatedListNode extends BaseNode {
  /**
   * The class of a page of `Item`s, the same one on every call.
   *
   * @param {typeof BaseNode} Item the kind of every item
   * @returns {typeof PaginatedListNode}
   */
  static of (Item) {
    if (!listClasses.has(Item)) {
      listClasses.set(Item, class extends PaginatedListNode {
        static {
          this.field('nodes', [Item])
          this.field('pageInfo', PageInfoNode)
        }
      })
    }
    return listClasses.get(Item)
  }

  /** @type {boolean} whether more pages come after this one */
  get hasNext () {
    return this.pageInfo.hasNext
  }
}
