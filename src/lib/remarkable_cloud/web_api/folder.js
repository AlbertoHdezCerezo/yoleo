import { BaseApi } from '../base_api/base_api.js'
import { LOG_CONTEXT } from './http/client.js'
import { OperationsRegistry } from './graphql/operations_registry.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */
/** @typedef {import('./graphql/nodes/folder_node.js').FolderNode} FolderNode */

/**
 * @typedef {object} FolderDependencies what a folder needs to act
 * @property {GraphqlClient} graphqlClient runs its operations
 * @property {Logger} logger
 */

/**
 * A folder reached through the web app's API.
 *
 * The API creates a folder inside any parent id, even one that does not exist
 * or is in the trash, where the user never sees it. So `CreateFolder` checks
 * first that this folder is still among the library's folders (see its
 * validations in the `OperationsRegistry`).
 *
 * @example
 * const books = await account.fileSystem.findFolderByPath('/Books')
 * const novels = await books.createFolder('Novels')
 */
export class Folder extends BaseApi.Folder {
  static name = 'WebApi.Folder'

  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger

  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id, never empty; `'root'` for the top level
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.parentId the folder it is in, or null at the top level
   * @param {GraphqlClient} attributes.graphqlClient runs its operations
   * @param {Logger} attributes.logger
   * @throws {BaseApi.ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, parentId, graphqlClient, logger }) {
    super({ id, name, parentId })
    this.#graphqlClient = graphqlClient
    this.#logger = logger
  }

  /**
   * The folder the web API answered; at the top level (a parent null in
   * reads, `"root"` in `CreateFolder`'s answer), its `parentId` is null.
   *
   * @param {FolderNode} node
   * @param {FolderDependencies} dependencies
   * @returns {Folder}
   */
  static fromNode (node, dependencies) {
    return new Folder({ id: node.id, name: node.name, parentId: node.isAtTopLevel ? null : node.parentId, ...dependencies })
  }

  /**
   * Creates a folder inside this one, with `CreateFolder`. Unless this is the
   * top level, `CreateFolder` first checks that this folder is still among
   * the library's folders, so not deleted or in the trash: the API would
   * create the new folder there anyway, out of the user's sight.
   *
   * @param {string} name the new folder's name, never empty
   * @returns {Promise<Folder>} the new folder
   * @throws {BaseApi.ArgumentError} when the name is empty, or this folder is no longer in the cloud; nothing is created
   * @throws {import('./errors.js').ProtocolError} when the answer is not a folder with that name inside this one
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async createFolder (name) {
    const created = await this.#graphqlClient.run(OperationsRegistry.CREATE_FOLDER, { name, parentId: this.id })

    this.#logger.info(`created folder ${created.id} inside ${this.id}`, LOG_CONTEXT)
    return Folder.fromNode(created, { graphqlClient: this.#graphqlClient, logger: this.#logger })
  }
}
