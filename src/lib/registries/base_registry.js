import { watch } from 'node:fs'
import { join } from 'node:path'
import { extend } from '../declarations/index.js'
import { RegistryDefinitionDsl } from './mixins/registry_definition_dsl.js'
import { RootFolder } from './root_folder.js'

/**
 * A registry: folders whose classes are listed by their file names instead
 * of by hand, in an index.js per folder written from them, so adding a
 * class is adding its file. A subclass declares its files and root folders
 * in its static block; scripts/registries.js generates every registry's
 * export index. See docs/design/components.md.
 *
 * @example
 * class ComponentsRegistry extends BaseRegistry {
 *   static {
 *     this.files('_controller.js')
 *     this.root('lib/ui_framework/components', { namespace: 'Ui' })
 *     this.root('app/components')
 *   }
 * }
 *
 * new ComponentsRegistry({ source: '/…/src' }).generateExportIndex()
 */
export class BaseRegistry {
  static {
    extend(this, RegistryDefinitionDsl)
  }

  /** @type {string} */
  #source

  /**
   * @param {object} options
   * @param {string} options.source the absolute path the root folders are declared under (`src/`)
   */
  constructor ({ source }) {
    this.#source = source
  }

  /** @returns {RootFolder[]} its root folders: those with a namespace, then the one without, which re-exports them */
  get rootFolders () {
    const { suffix, roots } = this.constructor.definition
    const rootFolder = ({ folder, namespace }, namedRootFolders) =>
      new RootFolder({ path: join(this.#source, folder), suffix, namespace, namedRootFolders })
    const namedRootFolders = roots.filter((root) => root.hasNamespace).map((root) => rootFolder(root, []))
    const unnamedRootFolders = roots.filter((root) => !root.hasNamespace).map((root) => rootFolder(root, namedRootFolders))
    return [...namedRootFolders, ...unnamedRootFolders]
  }

  /**
   * Writes the index.js of every namespace folder under its root folders.
   *
   * @throws {import('../declarations/index.js').DeclarationError} when its declarations are wrong
   * @throws {import('./errors.js').RegistryError} when two of the files and folders an index exports share a name
   */
  generateExportIndex () {
    this.constructor.definition.validate()
    this.rootFolders.forEach((rootFolder) => rootFolder.generateExportIndex())
  }

  /**
   * Writes the indexes again whenever a file or a folder is added or removed under its root folders.
   *
   * @param {object} options
   * @param {(error: Error) => void} options.onError told when the indexes can't be written (a file named like a
   *   folder next to it), so watching goes on until the name is fixed
   * @returns {import('node:fs').FSWatcher[]} one per root folder, each closed to stop watching
   */
  watch ({ onError }) {
    const generateExportIndex = () => {
      try {
        this.generateExportIndex()
      } catch (error) {
        onError(error) // an error thrown from a watcher's listener would end the process
      }
    }
    return this.rootFolders.map((rootFolder) => watch(rootFolder.path, { recursive: true }, generateExportIndex))
  }
}
