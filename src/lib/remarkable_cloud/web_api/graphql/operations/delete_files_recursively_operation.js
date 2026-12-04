import { GraphqlOperation } from '../operation.js'

/**
 * Deletes files for good: input `{ ids }`. It answers how many items it
 * deleted, a whole number. It deletes only items in the trash, answering 0
 * for any other and for an unknown id, with no error. A folder's id deletes
 * the folder and everything in it. Deleting takes effect late: right after
 * a move to the trash, it may miss the item, or answer a wrong count.
 * `WebApi.Document#delete` deals with all of these.
 */
export class DeleteFilesRecursivelyOperation extends GraphqlOperation {
  static {
    this.mutation('DeleteFilesRecursively')
    this.endpoint('deleteFilesRecursively', { ids: '[String!]!' })
    this.returns(Number)
  }
}
