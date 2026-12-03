import { ArgumentError, notImplemented } from './errors.js'

/** @typedef {import('./document.js').Document} Document */

/**
 * @typedef {object} UploadOptions
 * @property {string} [name] the document's name in the library; the file's own name unless given
 * @property {(progress: number) => void} [onProgress] called as the file is sent, from 0 to 1
 */

/**
 * A folder in a reMarkable library, whichever API reached it.
 *
 * @example
 * const folder = await account.fileSystem.findFolderByPath('/Books')
 * const document = await folder.upload(file, { name: 'Dune', onProgress })
 */
export class Folder {
  static name = 'BaseApi.Folder'

  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id, never empty
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.parentId the folder it is in, or null at the top level
   * @throws {ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, parentId }) {
    if (!id) throw new ArgumentError('a folder needs a non-empty id')
    if (!name) throw new ArgumentError(`folder ${id} needs a non-empty name`)

    /** @type {string} */
    this.id = id
    /** @type {string} */
    this.name = name
    /** @type {string | null} */
    this.parentId = parentId
  }

  /**
   * Creates a folder inside this one.
   *
   * @param {string} name the new folder's name
   * @returns {Promise<Folder>} the new folder
   */
  async createFolder (name) {
    throw notImplemented(this, 'createFolder()')
  }

  /**
   * Sends a file to this folder as a new document.
   *
   * @param {Blob} file a PDF or EPUB file
   * @param {UploadOptions} [options]
   * @returns {Promise<Document>} the new document
   * @throws {import('./errors.js').FileTooLargeError} when the file is over the cloud's limit
   */
  async upload (file, options) {
    throw notImplemented(this, 'upload()')
  }
}
