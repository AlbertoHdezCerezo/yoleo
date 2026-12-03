import { notImplemented } from './errors.js'

/** @typedef {import('./folder.js').Folder} Folder */
/** @typedef {import('./document.js').Document} Document */

/**
 * The library of a reMarkable account, whichever API reached it: its folders
 * and documents.
 *
 * @example
 * const folder = await account.fileSystem.findFolderByPath('/Books')
 * const document = await account.fileSystem.findDocumentById(id)
 */
export class FileSystem {
  static name = 'BaseApi.FileSystem'

  /**
   * The top level of the library, as a folder: where items without a parent
   * folder are. An API overrides it as a getter: the base getter has no
   * setter, so assigning `this.topLevelFolder` throws, and the contract suite
   * looks for the getter.
   *
   * @type {Folder}
   */
  get topLevelFolder () {
    throw notImplemented(this, 'topLevelFolder')
  }

  /**
   * Every folder of the library, outside the trash.
   *
   * @returns {Promise<Folder[]>}
   */
  async listFolders () {
    throw notImplemented(this, 'listFolders()')
  }

  /**
   * The folder at a path such as `'/Books/Novels'`.
   *
   * @param {string} path folder names from the top level, separated by `/`
   * @returns {Promise<Folder | null>} the folder, or null when there is none
   */
  async findFolderByPath (path) {
    throw notImplemented(this, 'findFolderByPath()')
  }

  /**
   * The document with this id, in the trash or not.
   *
   * @param {string} id
   * @returns {Promise<Document | null>} the document, or null when it is not in the cloud
   */
  async findDocumentById (id) {
    throw notImplemented(this, 'findDocumentById()')
  }
}
