import { pascalCase } from './support.js'

/**
 * A file a registry exports: one whose name ends with the registry's suffix,
 * exporting one class named after the file. Its folder's index re-exports
 * the class under the file's name without the suffix.
 *
 * @example
 * const entryFile = new EntryFile({ file: 'progress_bar_controller.js', suffix: '_controller.js' })
 * entryFile.name      // 'ProgressBar'
 * entryFile.className // 'ProgressBarController'
 * entryFile.exportClauseFrom(folder) // "export { ProgressBarController as ProgressBar } from './progress_bar_controller.js'"
 */
export class EntryFile {
  /** @type {string} */
  #file
  /** @type {string} */
  #suffix

  /**
   * @param {object} options
   * @param {string} options.file its name, in its folder (`progress_bar_controller.js`)
   * @param {string} options.suffix what the name of every entry file ends with (`_controller.js`)
   */
  constructor ({ file, suffix }) {
    this.#file = file
    this.#suffix = suffix
  }

  /** @returns {string} the name it is exported under: the file's, without the suffix (`ProgressBar`) */
  get name () {
    return pascalCase(this.#file.slice(0, -this.#suffix.length))
  }

  /** @returns {string} the class the file exports, named after the file (`ProgressBarController`) */
  get className () {
    return pascalCase(this.#file.slice(0, -'.js'.length))
  }

  /**
   * @param {import('./namespace_folder.js').NamespaceFolder} parent the folder whose index exports it: always its own
   * @returns {string} `export { ProgressBarController as ProgressBar } from './progress_bar_controller.js'`
   */
  exportClauseFrom (parent) {
    return `export { ${this.className} as ${this.name} } from './${this.#file}'`
  }
}
