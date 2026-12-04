import { BaseValidator } from './base_validator.js'
import { FolderNode, TOP_LEVEL_ID } from '../nodes/folder_node.js'

/**
 * That an input value is the top level (`'root'`) or a folder of the library
 * outside the trash, for writes the API accepts under any parent, even a
 * missing or trashed one, where the user never sees the result.
 *
 * It costs requests: unless the value is `'root'`, it lists every folder with
 * `Folders` (one request per 100 folders) before the operation is sent. A
 * folder trashed between that listing and the write cannot be caught.
 *
 * @example
 * this.validatesExistingFolder('parentId')   // in an operation's static block
 */
export class ExistingFolderValidator extends BaseValidator {
  /**
   * @param {string} key the input value it checks (`'parentId'`)
   */
  constructor (key) {
    super()
    /** @type {string} */
    this.key = key
  }

  /**
   * @param {import('../run_context.js').RunContext} context
   * @returns {Promise<string | undefined>}
   */
  async validate (context) {
    const id = context.input[this.key]
    if (id === TOP_LEVEL_ID) return

    const lists = await context.graphqlClient.runAllPages(context.operations.FOLDERS, { limit: context.operations.FOLDERS.PAGE_SIZE })
    const folders = FolderNode.outsideTrash(lists.flatMap((list) => list.nodes))
    if (!folders.some((folder) => folder.id === id)) return `folder ${id} is no longer in the cloud`
  }
}
