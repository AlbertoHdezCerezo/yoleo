import { BaseApi } from '../base_api/base_api.js'
import { CloudRejectedError, DocumentGoneError, NetworkError, ProtocolError } from './errors.js'
import { TOP_LEVEL_ID, TRASH_ID } from './folder.js'
import { LOG_CONTEXT } from '../log_context.js'
import * as Operations from './graphql/operations/index.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */
/** @typedef {import('./graphql/nodes/document_node.js').DocumentNode} DocumentNode */
/** @typedef {import('./folder.js').Folder} Folder */

/** The GraphQL error code of an update to an id the cloud does not know. */
const NOT_FOUND = 'NOT_FOUND'

/** How long `delete` waits before each read back, in milliseconds: deleting takes effect late. */
const READ_BACK_WAITS_MS = [1000, 2000, 4000]

/** How many times `delete` sends `DeleteFilesRecursively` before it gives up. */
const DELETE_ATTEMPTS = 2

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A document reached through the web app's API, and what YoLeo can do with
 * it: `rename`, `moveTo` another folder or the top level, `trash` and
 * `delete` for good, each one document at a time.
 *
 * A Document is a value: each action returns a new one and leaves this one
 * unchanged. Every action fails with a `DocumentGoneError` when the cloud no
 * longer has the document (DM-10), and with a `ProtocolError` when the
 * answer is not this document with the change made (SH-8).
 *
 * **`moveTo` checks the folder first.** The API moves a document under any
 * parent id, even one that does not exist or is in the trash, where the user
 * never sees it. So the folder must still be among the library's folders
 * (`Folder#validateIsStillInTheCloud`), as for `createFolder` and `upload`.
 *
 * **`delete` reads first, and reads back.** `DeleteFilesRecursively` on a
 * folder's id deletes the folder and everything in it, so nothing is written
 * unless the id is a document's. The API deletes only from the trash, so the
 * document is trashed first. Deleting takes effect late, and its count may
 * be wrong right after a move to the trash, so the count is not trusted: the
 * document is read back until it is gone, and deleted again once if it is
 * still there.
 *
 * @example
 * const document = await account.fileSystem.findDocumentById(id)
 * const renamed = await document.rename('Dune (2021)')
 * const moved = await renamed.moveTo(novels)            // folderId: novels.id
 * const trashed = await moved.trash()                   // inTrash: true, folderId: null
 * await trashed.delete()                                // gone for good
 */
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'

  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger

  /**
   * @param {object} attributes
   * @param {string} attributes.id the document's id, never empty
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.folderId the folder it is in; null at the top level and while it is in the trash
   * @param {boolean} attributes.inTrash whether it is in the trash
   * @param {GraphqlClient} attributes.graphqlClient runs its operations
   * @param {Logger} attributes.logger
   * @throws {BaseApi.ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, folderId, inTrash, graphqlClient, logger }) {
    super({ id, name, folderId, inTrash })
    this.#graphqlClient = graphqlClient
    this.#logger = logger
  }

  /**
   * The document the web API answered: in the trash when its parent is
   * `"trash"`, and then with `folderId` null, as `BaseApi` says.
   *
   * @param {DocumentNode} node
   * @param {object} clients
   * @param {GraphqlClient} clients.graphqlClient runs its operations
   * @param {Logger} clients.logger
   * @returns {Document}
   */
  static fromNode ({ id, name, parentId }, { graphqlClient, logger }) {
    const inTrash = parentId === TRASH_ID
    return new Document({ id, name, folderId: inTrash ? null : parentId, inTrash, graphqlClient, logger })
  }

  /**
   * Gives the document a new name, with `RenameFile` (DM-5).
   *
   * @param {string} name the new name, never blank
   * @returns {Promise<Document>} the document with its new name
   * @throws {BaseApi.ArgumentError} when the name is blank; nothing is sent
   * @throws {DocumentGoneError} when the cloud no longer has the document (DM-10)
   * @throws {ProtocolError} when the answer is not this document with the new name
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async rename (name) {
    this.#validateNameIsNotBlank(name, `rename document ${this.id}`)

    const answer = await this.#run(Operations.RenameFile, { ids: [this.id], name })
    this.#validateAnswerIsThisDocumentChanged(answer, Operations.RenameFile, (renamed) => renamed.name === name)

    this.#logger.info(`renamed document ${this.id}`, LOG_CONTEXT)
    return this.#with({ name })
  }

  /**
   * Moves the document into a folder, or to the top level, with `MoveFiles`
   * (DM-3); out of the trash too. It first checks that the folder is still
   * among the library's folders (`Folder#validateIsStillInTheCloud`), so not
   * deleted or in the trash: the API would move the document there anyway,
   * out of the user's sight.
   *
   * @param {Folder} folder where to move it; `fileSystem.topLevelFolder` for the top level
   * @returns {Promise<Document>} the document in that folder, `folderId` null at the top level
   * @throws {BaseApi.ArgumentError} when the folder is no longer in the cloud; nothing is moved
   * @throws {DocumentGoneError} when the cloud no longer has the document (DM-10)
   * @throws {ProtocolError} when the answer is not this document in that folder
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async moveTo (folder) {
    await folder.validateIsStillInTheCloud(`move document ${this.id} into ${folder.id}`)

    const toTopLevel = folder.id === TOP_LEVEL_ID
    const answer = await this.#run(Operations.MoveFiles, { ids: [this.id], newParentId: folder.id })
    // At the top level, the API may answer the parent as "root" or as null.
    const isInFolder = ({ parentId }) => toTopLevel ? [TOP_LEVEL_ID, null].includes(parentId) : parentId === folder.id
    this.#validateAnswerIsThisDocumentChanged(answer, Operations.MoveFiles, isInFolder)

    this.#logger.info(`moved document ${this.id} into ${folder.id}`, LOG_CONTEXT)
    return this.#with({ folderId: toTopLevel ? null : folder.id, inTrash: false })
  }

  /**
   * Moves the document to the trash, where it can still be recovered, with
   * `MoveFiles` into `"trash"` (DM-6).
   *
   * @returns {Promise<Document>} the document in the trash: `inTrash` true, `folderId` null
   * @throws {DocumentGoneError} when the cloud no longer has the document (DM-10)
   * @throws {ProtocolError} when the answer is not this document in the trash
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async trash () {
    const answer = await this.#run(Operations.MoveFiles, { ids: [this.id], newParentId: TRASH_ID })
    this.#validateAnswerIsThisDocumentChanged(answer, Operations.MoveFiles, ({ parentId }) => parentId === TRASH_ID)

    this.#logger.info(`moved document ${this.id} to the trash`, LOG_CONTEXT)
    return this.#with({ folderId: null, inTrash: true })
  }

  /**
   * Deletes the document for good, from its folder or from the trash (DM-8):
   * 1. reads it with `Document`: an id that is not a document's (gone, or a
   *    folder's) writes nothing, as deleting a folder's id would delete
   *    everything in it;
   * 2. moves it to the trash, unless it is there already: the API deletes
   *    only from the trash;
   * 3. deletes it with `DeleteFilesRecursively`, whose count is not trusted;
   * 4. reads it back until it is gone, after 1, 2, then 4 seconds; if it is
   *    still there, deletes it once more and reads back the same way.
   *
   * @returns {Promise<void>} once the cloud answers that the document is gone
   * @throws {DocumentGoneError} when the cloud no longer has the document, or the id is a folder's (DM-10)
   * @throws {NetworkError} when the document is still there after the second
   *   attempt: deleting is not confirmed, and the document is at worst still
   *   in the trash; also on no answer, a timeout or HTTP 5xx
   * @throws {ProtocolError} when an answer is not what the API answers
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async delete () {
    const node = await this.#graphqlClient.run(Operations.Document, { id: this.id })
    if (node === null) throw this.#goneError()
    if (node.parentId !== TRASH_ID) await this.trash()

    const reads = await this.#deleteUntilGone()
    this.#logger.info(`deleted document ${this.id} (confirmed after ${reads} ${reads === 1 ? 'read' : 'reads'})`, LOG_CONTEXT)
  }

  // This document with some attributes changed, able to act in turn.
  #with (changes) {
    const { id, name, folderId, inTrash } = this
    return new Document({ id, name, folderId, inTrash, ...changes, graphqlClient: this.#graphqlClient, logger: this.#logger })
  }

  // Runs an operation on this document: NOT_FOUND means the cloud no longer has it.
  async #run (operation, input) {
    try {
      return await this.#graphqlClient.run(operation, input)
    } catch (error) {
      if (error instanceof CloudRejectedError && error.code === NOT_FOUND) throw this.#goneError(error)
      throw error
    }
  }

  #goneError (cause) {
    this.#logger.warn(`document ${this.id}: not in the cloud`, LOG_CONTEXT)
    return new DocumentGoneError(`document ${this.id} is no longer in the cloud`, { cause })
  }

  // Deletes and reads back; once more if still there. Resolves with how many reads it took.
  async #deleteUntilGone (attempt = 1, readsBefore = 0) {
    await this.#run(Operations.DeleteFilesRecursively, { ids: [this.id] })

    const reads = await this.#readsUntilGone()
    if (reads !== null) return readsBefore + reads
    if (attempt < DELETE_ATTEMPTS) return this.#deleteUntilGone(attempt + 1, readsBefore + READ_BACK_WAITS_MS.length)

    this.#logger.warn(`delete document ${this.id}: still there after ${DELETE_ATTEMPTS} attempts`, LOG_CONTEXT)
    throw new NetworkError(`document ${this.id}: deletion not confirmed after ${DELETE_ATTEMPTS} attempts`)
  }

  // Reads the document after each wait until the cloud answers null: how many reads that took, or null if it never did.
  async #readsUntilGone ([waitMs, ...waits] = READ_BACK_WAITS_MS, reads = 1) {
    await wait(waitMs)
    const node = await this.#graphqlClient.run(Operations.Document, { id: this.id })
    if (node === null) return reads
    return waits.length === 0 ? null : this.#readsUntilGone(waits, reads + 1)
  }

  // The API answers an empty name with a server error (HTTP 500), and would show a blank one as is.
  #validateNameIsNotBlank (name, action) {
    if (name.trim() !== '') return

    this.#logger.warn(`${action}: the name is blank`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`${action}: the name is blank`)
  }

  // YoLeo changes one document at a time, so the answer must be that one document, changed.
  #validateAnswerIsThisDocumentChanged (answer, operation, isChanged) {
    if (answer.length === 1 && answer[0].id === this.id && isChanged(answer[0])) return

    const message = `graphql ${operation.operationName}: the answer is not document ${this.id} changed`
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }
}
