import { BaseApi } from '../base_api/base_api.js'
import { Document } from './document.js'
import { ProtocolError } from './errors.js'
import { Folder, TOP_LEVEL_ID, TRASH_ID } from './folder.js'
import { LOG_CONTEXT } from './http/client.js'
import { OperationsRegistry } from './graphql/operations_registry.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */
/** @typedef {import('./folder.js').GraphqlFolder} GraphqlFolder */

/** What the web app calls the top level. */
const TOP_LEVEL_NAME = 'My files'

/** How many folders each `Folders` request asks for. */
const PAGE_SIZE = 100

/**
 * The library of an account reached through the web app's API.
 *
 * **The privacy boundary (SH-6).** YoLeo lists and creates folders, but never
 * reads a document it did not send, not even its name. So folders are listed
 * with `Folders`, a query that answers only folders, and a document is only
 * ever read by an id YoLeo already holds (`Document`): there is no way here
 * to list documents.
 *
 * **The top level and the trash.** Reads give a top-level item `parentId`
 * null; writes call the top level `"root"`. An item in the trash has
 * `parentId: "trash"`, and a folder inside a trashed folder keeps its own
 * parent, so a folder is in the trash when it or one of its ancestors is.
 *
 * **Creating folders.** The API creates a folder under any parent id, even one
 * that does not exist, where the user would never see it; so
 * `Folder#createFolder` checks its folder is still listed first.
 *
 * @example
 * const fileSystem = account.fileSystem
 * await fileSystem.listFolders()                 // every folder not in the trash
 * await fileSystem.findFolderByPath('/Books')    // a Folder, or null
 * await fileSystem.findDocumentById(id)          // a Document, or null when it is not in the cloud
 */
export class FileSystem extends BaseApi.FileSystem {
  static name = 'WebApi.FileSystem'

  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger
  /** @type {Folder} */
  #topLevelFolder

  /**
   * @param {object} dependencies
   * @param {GraphqlClient} dependencies.graphqlClient runs its operations
   * @param {Logger} dependencies.logger
   */
  constructor ({ graphqlClient, logger }) {
    super({ logger })
    this.#graphqlClient = graphqlClient
    this.#logger = logger
    this.#topLevelFolder = new Folder({ id: TOP_LEVEL_ID, name: TOP_LEVEL_NAME, parentId: null, ...this.#folderDependencies })
  }

  /**
   * The top level, as a folder: id `'root'`, as the web API calls it in
   * writes, and named "My files", as the web app does.
   *
   * @type {Folder}
   */
  get topLevelFolder () {
    return this.#topLevelFolder
  }

  /**
   * Every folder of the library outside the trash, read with `Folders`,
   * 100 at a time, until the last page. No document is requested or received.
   *
   * @returns {Promise<Folder[]>}
   * @throws {ProtocolError} when an answer has no list of folders
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async listFolders () {
    const { nodes, requests } = await this.#readFolders(0)
    const parentIds = new Map(nodes.map(({ id, parentId }) => [id, parentId]))

    const folders = nodes
      .filter(({ id }) => !this.#isInTrash(id, parentIds))
      .map((node) => Folder.fromGraphql(node, this.#folderDependencies))

    this.#logger.info(`listed ${folders.length} folders in ${requests} ${requests === 1 ? 'request' : 'requests'}`, LOG_CONTEXT)
    return folders
  }

  /**
   * The document with this id, read with `Document`, in the trash or not.
   * The API answers an unknown id and a folder's id the same way, so both
   * give null; YoLeo only asks for documents it sent.
   *
   * @param {string} id
   * @returns {Promise<Document | null>} the document, or null when it is not in the cloud (DM-10)
   * @throws {ProtocolError} when the answer has no `document`
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async findDocumentById (id) {
    const data = await this.#graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
    if (data.document === undefined) this.#failWith(`graphql Document: unexpected answer (no document) for ${id}`)

    if (data.document === null) {
      this.#logger.info(`document ${id}: not in the cloud`, LOG_CONTEXT)
      return null
    }
    return Document.fromGraphql(data.document)
  }

  get #folderDependencies () {
    return { fileSystem: this, graphqlClient: this.#graphqlClient, logger: this.#logger }
  }

  // Every folder node from `offset` on, page by page, and how many requests it took.
  async #readFolders (offset) {
    const { folders } = await this.#graphqlClient.run(OperationsRegistry.FOLDERS, { limit: PAGE_SIZE, offset })
    if (!Array.isArray(folders?.nodes)) this.#failWith('graphql Folders: unexpected answer (no list of folders)')

    if (!folders.pageInfo?.hasNext) return { nodes: folders.nodes, requests: 1 }

    const rest = await this.#readFolders(offset + PAGE_SIZE)
    return { nodes: [...folders.nodes, ...rest.nodes], requests: rest.requests + 1 }
  }

  // Whether the folder or one of its ancestors has the trash as its parent.
  #isInTrash (id, parentIds) {
    const parentId = parentIds.get(id)
    if (parentId === TRASH_ID) return true
    return parentIds.has(parentId) && this.#isInTrash(parentId, parentIds)
  }

  #failWith (message) {
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }
}
