import { notImplemented } from './errors.js'

/** @typedef {import('./folder.js').Folder} Folder */
/** @typedef {import('./document.js').Document} Document */
/** @typedef {import('../../logging/logger.js').Logger} Logger */

/** The context of every log of the cloud library. */
const LOG_CONTEXT = Object.freeze({ area: 'cloud' })

const PATH_SEPARATOR = '/'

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

  /** @type {Logger} */
  #logger

  /**
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   */
  constructor ({ logger }) {
    this.#logger = logger
  }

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
   * The folder at a path such as `'/Books/Novels'`, found in `listFolders()`,
   * so every API has it. Names match exactly, level by level; `'/'` is the
   * top level. When a level has two folders with the same name, the one with
   * the smallest id is used, so the answer is always the same, and a warning
   * is logged.
   *
   * @param {string} path folder names from the top level, separated by `/`
   * @returns {Promise<Folder | null>} the folder, or null when a level is missing
   */
  async findFolderByPath (path) {
    const names = path.split(PATH_SEPARATOR).filter((name) => name !== '')
    if (names.length === 0) return this.topLevelFolder

    const folders = await this.listFolders()
    const [topLevelName, ...innerNames] = names
    // Top-level folders have `parentId` null, whatever the top level's own id.
    const topLevelChild = this.#childNamed(folders, null, topLevelName)
    return innerNames.reduce((parent, name) => parent && this.#childNamed(folders, parent.id, name), topLevelChild)
  }

  // The folder named `name` inside the folder `parentId`, the one with the
  // smallest id when there are several, or null.
  #childNamed (folders, parentId, name) {
    const [first, ...others] = folders
      .filter((folder) => folder.parentId === parentId && folder.name === name)
      .sort((one, other) => one.id < other.id ? -1 : 1)

    if (others.length > 0) {
      const where = parentId === null ? 'at /' : `inside ${parentId}`
      this.#logger.warn(`${others.length + 1} folders named the same ${where}; using ${first.id}`, LOG_CONTEXT)
    }
    return first ?? null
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
