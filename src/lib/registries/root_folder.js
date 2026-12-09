import { NamespaceFolder } from './namespace_folder.js'

/**
 * A folder a registry declares at its top. A root with a namespace is a
 * namespace folder named by it, so its top-level files belong to it
 * (`Ui.Button`). A root without one exports no files of its own: its
 * folders are the namespaces at the top, and its index also re-exports the
 * roots with a namespace, so one index exports everything.
 *
 * @example
 * const ui = new RootFolder({ path: '/…/lib/ui_framework/components', suffix: '_controller.js', namespace: 'Ui' })
 * new RootFolder({ path: '/…/app/components', suffix: '_controller.js', namespace: null, namedRootFolders: [ui] }).generateExportIndex()
 * // app/components/index.js: export * as Surfaces from './surfaces/index.js'
 * //                          export * as Ui from '../../lib/ui_framework/components/index.js'
 */
export class RootFolder extends NamespaceFolder {
  /** @type {string | null} */
  #namespace
  /** @type {RootFolder[]} */
  #namedRootFolders

  /**
   * @param {object} options
   * @param {string} options.path its absolute path
   * @param {string} options.suffix what the name of every entry file ends with (`_controller.js`)
   * @param {string | null} options.namespace the namespace its top-level files belong to (`Ui`); null for a root
   *   whose folders are the namespaces
   * @param {RootFolder[]} [options.namedRootFolders] the roots with a namespace its index re-exports, for a root without one
   */
  constructor ({ path, suffix, namespace, namedRootFolders = [] }) {
    super({ path, suffix })
    this.#namespace = namespace
    this.#namedRootFolders = namedRootFolders
  }

  /** @returns {string | null} the namespace it is exported as; null for a root without one, which nothing re-exports */
  get name () {
    return this.#namespace
  }

  /** @returns {boolean} whether its top-level files belong to a namespace of its own (`Ui`) */
  get hasNamespace () {
    return this.#namespace !== null
  }

  /** @returns {import('./entry_file.js').EntryFile[]} its entry files, for a root with a namespace; none otherwise */
  get exportedEntryFiles () {
    return this.hasNamespace ? this.entryFiles : []
  }

  /** @returns {Array<import('./entry_file.js').EntryFile | NamespaceFolder>} what its index exports, the roots with a namespace last */
  get exportedFilesAndFolders () {
    return [...super.exportedFilesAndFolders, ...this.#namedRootFolders]
  }
}
