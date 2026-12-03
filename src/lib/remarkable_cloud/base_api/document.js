import { ArgumentError, notImplemented } from './errors.js'

/** @typedef {import('./folder.js').Folder} Folder */

/**
 * A document in a reMarkable library, whichever API reached it. An action on a
 * document that is no longer in the cloud throws a DocumentGoneError.
 *
 * @example
 * const document = await account.fileSystem.findDocumentById(id)
 * await document.rename('Dune (2021)')
 */
export class Document {
  static name = 'BaseApi.Document'

  /**
   * @param {object} attributes
   * @param {string} attributes.id the document's id, never empty
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.folderId the folder it is in; null at the top level and while it is in the trash
   * @param {boolean} attributes.inTrash whether it is in the trash
   * @throws {ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, folderId, inTrash }) {
    if (!id) throw new ArgumentError('a document needs a non-empty id')
    if (!name) throw new ArgumentError(`document ${id} needs a non-empty name`)

    /** @type {string} */
    this.id = id
    /** @type {string} */
    this.name = name
    /** @type {string | null} */
    this.folderId = folderId
    /** @type {boolean} */
    this.inTrash = inTrash
  }

  /**
   * Gives the document a new name.
   *
   * @param {string} name
   * @returns {Promise<Document>} the renamed document
   * @throws {import('./errors.js').DocumentGoneError} when it is no longer in the cloud
   */
  async rename (name) {
    throw notImplemented(this, 'rename()')
  }

  /**
   * Moves the document to another folder.
   *
   * @param {Folder} folder
   * @returns {Promise<Document>} the moved document
   * @throws {import('./errors.js').DocumentGoneError} when it is no longer in the cloud
   */
  async moveTo (folder) {
    throw notImplemented(this, 'moveTo()')
  }

  /**
   * Moves the document to the trash.
   *
   * @returns {Promise<Document>} the trashed document
   * @throws {import('./errors.js').DocumentGoneError} when it is no longer in the cloud
   */
  async trash () {
    throw notImplemented(this, 'trash()')
  }

  /**
   * Deletes the document from the cloud.
   *
   * @returns {Promise<void>}
   * @throws {import('./errors.js').DocumentGoneError} when it is no longer in the cloud
   */
  async delete () {
    throw notImplemented(this, 'delete()')
  }
}
