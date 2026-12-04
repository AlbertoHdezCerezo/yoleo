import { BaseApi } from '../base_api/base_api.js'
import { ProtocolError } from './errors.js'
import { LOG_CONTEXT } from './http/client.js'
import { OperationsRegistry } from './graphql/operations_registry.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */
/** @typedef {import('./file_system.js').FileSystem} FileSystem */

/** The web API's id for the top level in writes; reads give top-level items `parentId` null. */
export const TOP_LEVEL_ID = 'root'

/** The web API's parent id for items in the trash. */
export const TRASH_ID = 'trash'

/**
 * @typedef {object} FolderDependencies what a folder needs to act
 * @property {FileSystem} fileSystem the library it is in
 * @property {GraphqlClient} graphqlClient runs its operations
 * @property {Logger} logger
 */

/**
 * @typedef {object} GraphqlFolder a folder as the web API answers it
 * @property {string} id
 * @property {string} name
 * @property {string | null} parentId null at the top level in reads; `"root"` in `CreateFolder`'s answer
 */

/**
 * A folder reached through the web app's API.
 *
 * The API creates a folder inside any parent id, even one that does not exist
 * or is in the trash, where the user never sees it. So `createFolder` checks
 * first that this folder is still among the library's folders.
 *
 * @example
 * const books = await account.fileSystem.findFolderByPath('/Books')
 * const novels = await books.createFolder('Novels')
 */
export class Folder extends BaseApi.Folder {
  static name = 'WebApi.Folder'

  /** @type {FileSystem} */
  #fileSystem
  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger

  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id, never empty; `'root'` for the top level
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.parentId the folder it is in, or null at the top level
   * @param {FileSystem} attributes.fileSystem the library it is in
   * @param {GraphqlClient} attributes.graphqlClient runs its operations
   * @param {Logger} attributes.logger
   * @throws {BaseApi.ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, parentId, fileSystem, graphqlClient, logger }) {
    super({ id, name, parentId })
    this.#fileSystem = fileSystem
    this.#graphqlClient = graphqlClient
    this.#logger = logger
  }

  /**
   * The folder the web API answered. A `parentId` of `"root"` (as
   * `CreateFolder` echoes it) is the top level, so it becomes null.
   *
   * @param {GraphqlFolder} node a folder of a `Folders` or `CreateFolder` answer
   * @param {FolderDependencies} dependencies
   * @returns {Folder}
   * @throws {ProtocolError} when it has no id or no name
   */
  static fromGraphql ({ id, name, parentId }, dependencies) {
    if (!id || !name) throw new ProtocolError(`graphql: a folder without an id or a name (${id || 'no id'})`)

    return new Folder({ id, name, parentId: parentId === TOP_LEVEL_ID ? null : parentId, ...dependencies })
  }

  /**
   * Creates a folder inside this one, with `CreateFolder`. Unless this is the
   * top level, it first checks that this folder is still among the library's
   * folders (`listFolders`), so not deleted or in the trash: the API would
   * create the new folder there anyway, out of the user's sight.
   *
   * @param {string} name the new folder's name, never empty
   * @returns {Promise<Folder>} the new folder
   * @throws {BaseApi.ArgumentError} when the name is empty, or this folder is no longer in the cloud; nothing is sent
   * @throws {ProtocolError} when the answer is not a folder with that name inside this one
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async createFolder (name) {
    this.#validateName(name)
    if (this.id !== TOP_LEVEL_ID) await this.#validateStillInTheCloud()

    const { createFolder: created } = await this.#graphqlClient.run(
      OperationsRegistry.CREATE_FOLDER,
      { input: { name, parentId: this.id } }
    )
    this.#validateCreated(created, name)

    this.#logger.info(`created folder ${created.id} inside ${this.id}`, LOG_CONTEXT)
    return Folder.fromGraphql(created, {
      fileSystem: this.#fileSystem,
      graphqlClient: this.#graphqlClient,
      logger: this.#logger
    })
  }

  // The API answers an empty name with a generic server error.
  #validateName (name) {
    if (!name) throw new BaseApi.ArgumentError(`a folder inside ${this.id} needs a non-empty name`)
  }

  async #validateStillInTheCloud () {
    const folders = await this.#fileSystem.listFolders()
    if (folders.some(({ id }) => id === this.id)) return

    this.#logger.warn(`create folder inside ${this.id}: the folder is no longer in the cloud`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`folder ${this.id} is no longer in the cloud`)
  }

  #validateCreated (created, name) {
    if (created?.name === name && created?.parentId === this.id) return

    const message = `graphql CreateFolder: the answer is not the new folder inside ${this.id}`
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }
}
