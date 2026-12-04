import { BaseApi } from '../../../base_api/base_api.js'
import { FolderNode, TOP_LEVEL_ID } from '../nodes/folder_node.js'

/**
 * The rule that an input value is the top level (`'root'`) or a folder of the
 * library outside the trash, for writes the API accepts under any parent,
 * even a missing or trashed one, where the user never sees the result.
 *
 * It costs requests: unless the value is `'root'`, it lists every folder with
 * `Folders` (one request per 100 folders) before the operation is sent.
 *
 * @example
 * this.validatesExistingFolder('parentId')   // in an operation's static block
 *
 * @param {string} key the input value it checks (`'parentId'`)
 * @returns {import('../operation_definition.js').InputValidation}
 */
export function validatesExistingFolder (key) {
  return {
    // The registry comes from the client: this module is imported by every operation, Folders included.
    async validate (input, { graphqlClient, operations }) {
      const id = input[key]
      if (id === TOP_LEVEL_ID) return

      const lists = await graphqlClient.runAllPages(operations.FOLDERS, { limit: operations.FOLDERS.PAGE_SIZE })
      const folders = FolderNode.outsideTrash(lists.flatMap((list) => list.nodes))
      if (!folders.some((folder) => folder.id === id)) throw new BaseApi.ArgumentError(`folder ${id} is no longer in the cloud`)
    }
  }
}
