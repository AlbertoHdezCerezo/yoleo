/** @typedef {import('../../lib/remarkable_cloud/base_api/folder.js').Folder} CloudFolder */

/** What separates the folders of a path. */
const PATH_SEPARATOR = '/'

/**
 * The folders of the reMarkable cloud as a tree, built from `listFolders()`,
 * which gives every folder at once and only its parent's id. The folder
 * picker opens it one level at a time (DL-5, UC7). Names and paths are the
 * user's: never logged nor kept (SE-5, SE-8).
 *
 * @example
 * const tree = new FolderTree(await account.fileSystem.listFolders())
 * tree.childrenOf(null)    // [TreeFolder Books, TreeFolder Papers]: the top level, by name
 * tree.childrenOf(booksId) // [TreeFolder Novels]: its path '/Books/Novels'
 */
export class FolderTree {
  /** @type {CloudFolder[]} */
  #folders
  /** @type {Map<string, CloudFolder>} id → folder */
  #foldersById

  /** @param {CloudFolder[]} folders every folder of the library, outside the trash */
  constructor (folders) {
    this.#folders = folders
    this.#foldersById = new Map(folders.map(folder => [folder.id, folder]))
  }

  /**
   * @param {string | null} parentId a folder's id, or null for the top level
   * @returns {TreeFolder[]} the folders in it, by name; none when no folder has that id
   */
  childrenOf (parentId) {
    return this.#folders
      .filter(folder => folder.parentId === parentId)
      .sort((one, other) => one.name.localeCompare(other.name))
      .map(folder => new TreeFolder(folder, this))
  }

  /**
   * @param {CloudFolder} folder
   * @returns {string} where it is, from the top level: `/Books/Novels`
   */
  pathOf (folder) {
    const parent = this.#foldersById.get(folder.parentId)
    return `${parent ? this.pathOf(parent) : ''}${PATH_SEPARATOR}${folder.name}`
  }

  /**
   * @param {CloudFolder} folder
   * @returns {boolean} whether any folder is in it
   */
  hasChildren (folder) {
    return this.#folders.some(child => child.parentId === folder.id)
  }
}

/**
 * A folder of a FolderTree, as the folder picker shows it: the fields of
 * `PickerFolder` (#207) but its children, which the picker asks for when it
 * opens it.
 */
export class TreeFolder {
  /** @type {CloudFolder} */
  #folder
  /** @type {FolderTree} */
  #tree

  /**
   * @param {CloudFolder} folder
   * @param {FolderTree} tree the tree it is in
   */
  constructor (folder, tree) {
    this.#folder = folder
    this.#tree = tree
  }

  /** @returns {string} its id in the cloud */
  get id () {
    return this.#folder.id
  }

  /** @returns {string} */
  get name () {
    return this.#folder.name
  }

  /** @returns {string} where it is, from the top level: `/Books/Novels` */
  get path () {
    return this.#tree.pathOf(this.#folder)
  }

  /** @returns {boolean} whether it has folders of its own */
  get hasChildren () {
    return this.#tree.hasChildren(this.#folder)
  }
}
