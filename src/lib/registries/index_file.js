import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'

/**
 * A namespace folder's index.js: the export clause of each entry file and
 * nested namespace folder it exports, read from the folder, one per line.
 *
 * @example
 * new IndexFile({ namespaceFolder }).dumpToIndexJsFile()
 * // export { LayoutController as Layout } from './layout_controller.js'
 * // export * as Sections from './sections/index.js'
 */
export class IndexFile {
  /** @type {import('./namespace_folder.js').NamespaceFolder} */
  #namespaceFolder

  /**
   * @param {object} options
   * @param {import('./namespace_folder.js').NamespaceFolder} options.namespaceFolder the folder it is the index of
   */
  constructor ({ namespaceFolder }) {
    this.#namespaceFolder = namespaceFolder
  }

  /** @returns {string} its absolute path */
  get path () {
    return join(this.#namespaceFolder.path, 'index.js')
  }

  /** @returns {string} a header saying it is written, then its folder's export clauses, one per line */
  get source () {
    return HEADER + this.#namespaceFolder.exportClauses.map((exportClause) => `${exportClause}\n`).join('')
  }

  /** Writes the source to the folder's index.js, unless it is already there, so bundlers and watchers see no change. */
  dumpToIndexJsFile () {
    if (this.#currentSource() !== this.source) writeFileSync(this.path, this.source)
  }

  #currentSource () {
    try {
      return readFileSync(this.path, 'utf8')
    } catch {
      return null // not written yet
    }
  }
}
