import { BaseApi } from '../base_api/base_api.js'
import { Document } from './document.js'
import { Folder, TOP_LEVEL_ID, TRASH_ID } from './folder.js'
import { LOG_CONTEXT } from '../log_context.js'
import * as Operations from './graphql/operations/index.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */

/** What the web app calls the top level. */
const TOP_LEVEL_NAME = 'My files'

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
 * **Creating folders and documents.** The API creates a folder or a document
 * under any parent id, even one that does not exist, where the user would
 * never see it; so `Folder#createFolder` and `Folder#upload` check their
 * folder is still listed first.
 *
 * **Folders just created.** The `Folders` listing trails the cloud's writes,
 * by a minute or more, and by much longer when no client listens to the
 * account's events. So the file system remembers each folder created through
 * it, and lists it until `Folders` does: a download into a folder just
 * created finds it, and finding it by its path does not create it again.
 *
 * @example
 * const fileSystem = account.fileSystem
 * await fileSystem.listFolders()                 // every folder not in the trash
 * await fileSystem.findFolderByPath('/Books')    // a Folder, or null
 * await fileSystem.findDocumentById(id)          // a Document, or null when it is not in the cloud
 * await fileSystem.findDocumentsByIds(ids)       // a Document or null per id, in the same order
 */
export class FileSystem extends BaseApi.FileSystem {
  static name = 'WebApi.FileSystem'

  /**
   * How many documents `findDocumentsByIds` asks for in one request. Not a
   * measured limit of the API: the recording of 4 Dec 2026 sent fewer.
   */
  static DOCUMENTS_PER_REQUEST = 25

  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger
  /** @type {Folder} */
  #topLevelFolder
  /** @type {Map<string, Folder>} folders created through this file system that `Folders` has not listed yet, by id */
  #unlistedFolders = new Map()

  /**
   * @param {object} dependencies
   * @param {GraphqlClient} dependencies.graphqlClient runs its operations
   * @param {Logger} dependencies.logger
   */
  constructor ({ graphqlClient, logger }) {
    super({ logger })
    this.#graphqlClient = graphqlClient
    this.#logger = logger
    this.#topLevelFolder = this.#folderFrom({ id: TOP_LEVEL_ID, name: TOP_LEVEL_NAME, parentId: null })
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
   * 100 at a time, until the last page, together with the folders created
   * through this file system that `Folders` does not list yet. No document
   * is requested or received.
   *
   * @returns {Promise<Folder[]>}
   * @throws {import('./errors.js').ProtocolError} when an answer is not a list of folders
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async listFolders () {
    const lists = await this.#graphqlClient.runAllPages(Operations.Folders, { limit: Operations.Folders.PAGE_SIZE })
    const listedNodes = lists.flatMap((list) => list.nodes)
    listedNodes.forEach(({ id }) => this.#unlistedFolders.delete(id))
    const nodes = [...listedNodes, ...this.#unlistedFolders.values()]
    const parentIds = new Map(nodes.map(({ id, parentId }) => [id, parentId]))

    const folders = nodes
      .filter(({ id }) => !this.#isInTrash(id, parentIds))
      .map((node) => this.#folderFrom(node))

    const requests = lists.length
    const unlisted = this.#unlistedFolders.size
    const notListedYet = unlisted > 0 ? ` (${unlisted} just created, not listed yet)` : ''
    this.#logger.info(`listed ${folders.length} folders${notListedYet} in ${requests} ${requests === 1 ? 'request' : 'requests'}`, LOG_CONTEXT)
    return folders
  }

  /**
   * Remembers a folder `Folder#createFolder` just created, so `listFolders`
   * lists it, and so `findFolderByPath` and `Folder#validateIsStillInTheCloud`
   * find it, until `Folders` lists it too. Kept for as long as this file
   * system, so one connection to the account.
   *
   * @param {Folder} folder the new folder
   * @returns {void}
   */
  rememberCreatedFolder (folder) {
    this.#unlistedFolders.set(folder.id, folder)
  }

  /**
   * The document with this id, read with `Document`, in the trash or not.
   * The API answers an unknown id and a folder's id the same way, so both
   * give null; YoLeo only asks for documents it sent.
   *
   * @param {string} id
   * @returns {Promise<Document | null>} the document, able to act, or null when it is not in the cloud (DM-10)
   * @throws {import('./errors.js').ProtocolError} when the answer has no `document`, or not a document
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async findDocumentById (id) {
    const node = await this.#graphqlClient.run(Operations.Document, { id })
    if (node === null) {
      this.#logger.info(`document ${id}: not in the cloud`, LOG_CONTEXT)
      return null
    }
    return this.#documentFrom(node)
  }

  /**
   * YoLeo's own documents, read again with `Document`, several per request
   * (`DOCUMENTS_PER_REQUEST` at most), one request after another. An empty
   * list sends none. See `BaseApi.FileSystem#findDocumentsByIds`.
   *
   * @param {string[]} ids ids of documents YoLeo holds
   * @returns {Promise<Array<Document | null>>} in the order of `ids`, each
   *   document able to act, or null when it is not in the cloud, or is a
   *   folder (DM-10)
   * @throws {import('./errors.js').ProtocolError} when an answer has no `document`, or not a document
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   * @throws {import('./errors.js').CloudRejectedError} when the API rejects a read
   */
  async findDocumentsByIds (ids) {
    if (ids.length === 0) return []

    const uniqueIds = [...new Set(ids)]
    const nodes = await this.#documentNodesFor(uniqueIds)
    const documents = new Map(uniqueIds.map((id, index) => [id, nodes[index] === null ? null : this.#documentFrom(nodes[index])]))

    // Counts only: never the ids or the names (SE-5, SH-6).
    const missing = nodes.filter((node) => node === null).length
    const notInTheCloud = missing > 0 ? ` (${missing} not in the cloud)` : ''
    const requests = Math.ceil(uniqueIds.length / FileSystem.DOCUMENTS_PER_REQUEST)
    const found = `found ${uniqueIds.length - missing} of ${uniqueIds.length} documents${notInTheCloud}`
    this.#logger.info(`${found} in ${requests} ${requests === 1 ? 'request' : 'requests'}`, LOG_CONTEXT)

    return ids.map((id) => documents.get(id))
  }

  // The Document node of each id, or null, in order: a request per
  // DOCUMENTS_PER_REQUEST ids, one after another.
  async #documentNodesFor (ids) {
    if (ids.length === 0) return []

    const batch = ids.slice(0, FileSystem.DOCUMENTS_PER_REQUEST)
    const nodes = await this.#graphqlClient.runEach(Operations.Document, batch.map((id) => ({ id })))
    return [...nodes, ...await this.#documentNodesFor(ids.slice(FileSystem.DOCUMENTS_PER_REQUEST))]
  }

  // A document of this library, able to act.
  #documentFrom (node) {
    return Document.fromNode(node, { graphqlClient: this.#graphqlClient, logger: this.#logger })
  }

  // A folder of this library, able to act.
  #folderFrom (node) {
    return Folder.fromNode(node, { fileSystem: this, graphqlClient: this.#graphqlClient, logger: this.#logger })
  }

  // Whether the folder or one of its ancestors has the trash as its parent.
  // `visited` stops the walk on a cycle of parents, which the API does not prevent.
  #isInTrash (id, parentIds, visited = new Set()) {
    const parentId = parentIds.get(id)
    if (parentId === TRASH_ID) return true
    if (!parentIds.has(parentId) || visited.has(parentId)) return false
    return this.#isInTrash(parentId, parentIds, new Set([...visited, id]))
  }
}
