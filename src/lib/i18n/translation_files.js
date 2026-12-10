import { existsSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { Translations } from './translations.js'

/** A translation file's name ends so; its compiled module adds `.js`. */
const SOURCE_SUFFIX = '.yml'
const COMPILED_SUFFIX = '.yml.js'

/** Where the compiled modules import Translations from. */
const TRANSLATIONS_MODULE = fileURLToPath(new URL('./translations.js', import.meta.url))

/**
 * One YAML translation file and the module compiled from it, next to it
 * (`base_layout.yml` → `base_layout.yml.js`), which builds its Translations:
 * what a component imports, since neither Rspack, Vite nor Jest loads YAML.
 *
 * @example
 * new TranslationFile({ path: '/…/src/app/components/surfaces/base_layout.yml', root: '/…/src' }).compile()
 */
class TranslationFile {
  /** @type {string} */
  #path
  /** @type {string} */
  #root

  /**
   * @param {object} options
   * @param {string} options.path its absolute path
   * @param {string} options.root the source folder, which the errors name it from
   */
  constructor ({ path, root }) {
    this.#path = path
    this.#root = root
  }

  /**
   * Writes the compiled module, unless it is already there, so bundlers and watchers see no change.
   *
   * @throws {import('./errors.js').TranslationFileError} when the file breaks one of Translations' rules
   */
  compile () {
    const compiledPath = `${this.#path}.js`
    const source = this.#compiledSource()
    if (!existsSync(compiledPath) || readFileSync(compiledPath, 'utf8') !== source) writeFileSync(compiledPath, source)
  }

  /**
   * @returns {string} the compiled module: a header saying it is written, then its Translations as the default export
   * @throws {import('./errors.js').TranslationFileError} when the file breaks one of Translations' rules
   */
  #compiledSource () {
    const source = relative(this.#root, this.#path)
    const texts = parse(readFileSync(this.#path, 'utf8')) ?? {}
    // built once here, so a wrong file fails the build rather than the page
    // eslint-disable-next-line no-new
    new Translations(texts, { source })

    const translationsModule = relative(dirname(this.#path), TRANSLATIONS_MODULE)
    return `// Written by scripts/registries.js from ${source}. Do not edit: edit that file.\n` +
      `import { Translations } from '${translationsModule.startsWith('.') ? '' : './'}${translationsModule}'\n\n` +
      `export default new Translations(${JSON.stringify(texts, null, 2)}, { source: ${JSON.stringify(source)} })\n`
  }
}

/**
 * Every YAML translation file under a source folder, compiled by
 * scripts/registries.js before every build, Storybook start and Jest run, and
 * again on every change in `npm run dev`. The compiled modules are not
 * committed (.gitignore). Node only: the browser imports the compiled modules.
 *
 * @example
 * new TranslationFiles({ root: '/…/src' }).compile()
 */
export class TranslationFiles {
  /** @type {string} */
  #root

  /** @param {{ root: string }} options the source folder, searched all the way down */
  constructor ({ root }) {
    this.#root = root
  }

  /**
   * Compiles every file, and removes the modules compiled from files that are gone.
   *
   * @throws {import('./errors.js').TranslationFileError} when a file breaks one of Translations' rules
   */
  compile () {
    this.#pathsEndingWith(COMPILED_SUFFIX)
      .filter(path => !existsSync(path.slice(0, -COMPILED_SUFFIX.length) + SOURCE_SUFFIX))
      .forEach(path => rmSync(path))
    this.#pathsEndingWith(SOURCE_SUFFIX).forEach(path => new TranslationFile({ path, root: this.#root }).compile())
  }

  /**
   * Compiles the files again whenever a translation file changes, is added or is removed.
   *
   * @param {object} options
   * @param {(error: Error) => void} options.onError told when a file can't be compiled, so watching goes on until
   *   it is fixed
   * @returns {import('node:fs').FSWatcher} closed to stop watching
   */
  watch ({ onError }) {
    return watch(this.#root, { recursive: true }, (_, name) => {
      if (!name?.endsWith(SOURCE_SUFFIX)) return
      try {
        this.compile()
      } catch (error) {
        onError(error) // an error thrown from a watcher's listener would end the process
      }
    })
  }

  /**
   * @param {string} suffix
   * @returns {string[]} the absolute paths of the files under the folder whose names end so
   */
  #pathsEndingWith (suffix) {
    return readdirSync(this.#root, { recursive: true })
      .filter(path => path.endsWith(suffix))
      .map(path => join(this.#root, path))
  }
}
