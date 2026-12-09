import { readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { duplicatesIn } from '../declarations/index.js'
import { EntryFile } from './entry_file.js'
import { RegistryError } from './errors.js'
import { IndexFile } from './index_file.js'
import { pascalCase, relativeImport } from './support.js'

// The base class every entry file extends, kept next to them (base_operation.js): never an entry file.
const BASE_CLASS_PREFIX = 'base_'

/**
 * A folder a registry exports as a namespace: its entry files, and its
 * subfolders that have entry files at any depth, as nested namespaces. A
 * subfolder with none (`mixins/`) is left out. It reads the disk once, when
 * first asked.
 *
 * @example
 * const folder = new NamespaceFolder({ path: '/…/surfaces/manager', suffix: '_controller.js' })
 * folder.generateExportIndex()
 * // surfaces/manager/index.js:          export { LayoutController as Layout } from './layout_controller.js'
 * //                                     export * as Sections from './sections/index.js'
 * // surfaces/manager/sections/index.js: export { DownloadsSectionController as DownloadsSection } from './downloads_section_controller.js'
 */
export class NamespaceFolder {
  /** @type {string} */
  #path
  /** @type {string} */
  #suffix
  /** @type {EntryFile[] | null} */
  #entryFiles = null
  /** @type {NamespaceFolder[] | null} */
  #nestedNamespaceFolders = null

  /**
   * @param {object} options
   * @param {string} options.path its absolute path
   * @param {string} options.suffix what the name of every entry file ends with (`_controller.js`)
   */
  constructor ({ path, suffix }) {
    this.#path = path
    this.#suffix = suffix
  }

  /** @returns {string} its absolute path */
  get path () {
    return this.#path
  }

  /** @returns {string} the namespace it is exported as: its folder's name (`Sections`) */
  get name () {
    return pascalCase(basename(this.#path))
  }

  /** @returns {EntryFile[]} its files ending with the suffix, its base class left out, by name */
  get entryFiles () {
    this.#entryFiles ??= readdirSync(this.#path)
      .filter((file) => file.endsWith(this.#suffix) && !file.startsWith(BASE_CLASS_PREFIX))
      .sort()
      .map((file) => new EntryFile({ file, suffix: this.#suffix }))
    return this.#entryFiles
  }

  /** @returns {EntryFile[]} the entry files its index exports: all of them */
  get exportedEntryFiles () {
    return this.entryFiles
  }

  /** @returns {NamespaceFolder[]} its subfolders that have files or folders to export, by name */
  get nestedNamespaceFolders () {
    this.#nestedNamespaceFolders ??= readdirSync(this.#path, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name)
      .sort()
      .map((name) => new NamespaceFolder({ path: join(this.#path, name), suffix: this.#suffix }))
      .filter((namespaceFolder) => namespaceFolder.hasFilesOrFolders)
    return this.#nestedNamespaceFolders
  }

  /** @returns {boolean} whether it has an entry file, or a nested namespace folder that has one at any depth */
  get hasFilesOrFolders () {
    return this.entryFiles.length > 0 || this.nestedNamespaceFolders.length > 0
  }

  /** @returns {Array<EntryFile | NamespaceFolder>} what its index exports: its entry files, then its nested namespace folders */
  get exportedFilesAndFolders () {
    return [...this.exportedEntryFiles, ...this.nestedNamespaceFolders]
  }

  /** @returns {string[]} its index's export clauses, in the same order */
  get exportClauses () {
    return this.exportedFilesAndFolders.map((exported) => exported.exportClauseFrom(this))
  }

  /**
   * @param {NamespaceFolder} parent the folder whose index exports it
   * @returns {string} `export * as Sections from './sections/index.js'`
   */
  exportClauseFrom (parent) {
    return `export * as ${this.name} from '${relativeImport(parent.path, this.#path)}/index.js'`
  }

  /** @returns {IndexFile} its index.js */
  get indexFile () {
    return new IndexFile({ namespaceFolder: this })
  }

  /**
   * Writes its index.js and every nested namespace folder's, depth first.
   *
   * @throws {RegistryError} when two of the files and folders an index exports share a name
   *   (`forms_controller.js` next to `forms/`); the indexes written before it stay
   */
  generateExportIndex () {
    this.validateUniqueNames()
    this.nestedNamespaceFolders.forEach((namespaceFolder) => namespaceFolder.generateExportIndex())
    this.indexFile.dumpToIndexJsFile()
  }

  /** @throws {RegistryError} naming the folder and the names, when two of the files and folders its index exports share one */
  validateUniqueNames () {
    const names = duplicatesIn(this.exportedFilesAndFolders.map(({ name }) => name))
    if (names.length === 0) return

    throw new RegistryError(`${this.#path}: its index would export ${names.join(', ')} twice; rename the file, folder or namespace`)
  }
}
