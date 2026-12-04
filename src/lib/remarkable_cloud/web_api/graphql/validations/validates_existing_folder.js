import { BaseApi } from '../../../base_api/base_api.js'
import { FolderNode, TOP_LEVEL_ID } from '../nodes/folder_node.js'
import { FOLDERS_PAGE_SIZE, OperationsRegistry } from '../operations_registry.js'

// A function declaration, not a const: the registry imports this module and calls it while this module imports the registry.
/**
 * The rule that an input value is the top level (`'root'`) or a folder of the
 * library outside the trash, for writes the API accepts under any parent,
 * even a missing or trashed one, where the user never sees the result.
 *
 * It costs requests: unless the value is `'root'`, it lists every folder with
 * `Folders` (one request per 100 folders) before the operation is sent.
 *
 * @example
 * validations: [validatesExistingFolder('parentId')]
 *
 * @param {string} key the input value it checks (`'parentId'`)
 * @returns {import('../operation.js').InputValidation}
 */
export function validatesExistingFolder (key) {
  return {
    async validate (input, { graphqlClient }) {
      const id = input[key]
      if (id === TOP_LEVEL_ID) return

      const lists = await graphqlClient.runAllPages(OperationsRegistry.FOLDERS, { limit: FOLDERS_PAGE_SIZE })
      const folders = FolderNode.outsideTrash(lists.flatMap((list) => list.nodes))
      if (!folders.some((folder) => folder.id === id)) throw new BaseApi.ArgumentError(`folder ${id} is no longer in the cloud`)
    }
  }
}
