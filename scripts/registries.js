#!/usr/bin/env node
// Writes the index.js of every registry: a folder whose files are listed by
// their names instead of by hand, so adding one is adding its file. The
// index files are not committed (.gitignore); they are written on
// `npm install`, before every Jest run, when the extension's and
// Storybook's configs load, and, in `npm run dev`, whenever a file is added
// or removed. No dependencies.
//
//   node scripts/registries.js [--watch]
//
// Every toolchain that loads our code (Rspack, Vite, Jest) imports the
// written index as ordinary code: none of their ways of listing files works
// in the others.

import { readdirSync, readFileSync, watch, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const INDEX = 'index.js'
// The base class every member of a registry extends, kept next to them: never listed.
const BASE_CLASS_PREFIX = 'base_'
const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'

const pascalCase = (snakeCase) => snakeCase.split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join('')

const currentSource = (path) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null // not written yet
  }
}

// An unchanged index is left alone, so bundlers and watchers see no change (and the watch below ends).
const writeIfChanged = (path, source) => {
  if (currentSource(path) !== source) writeFileSync(path, source)
}

/**
 * A folder whose files ending with a suffix each export one class, named
 * after the file. Its index re-exports every one under its name without the
 * suffix, for callers to import the folder as a namespace; other files in
 * the folder (stories, helpers) are left out, and so is the folder's base
 * class (`base_operation.js`), which is not one of its members.
 *
 * @example
 * new Registry({ folder: '/…/graphql/operations', suffix: '_operation.js' }).write()
 * // export { CreateFolderOperation as CreateFolder } from './create_folder_operation.js'
 *
 * new Registry({ folder: '/…/components/common', suffix: '_controller.js', defaultExport: true }).write()
 * // export { default as ProgressBar } from './progress_bar_controller.js'
 */
export class Registry {
  /** @type {string} */
  #folder
  /** @type {string} */
  #suffix
  /** @type {boolean} */
  #defaultExport

  /**
   * @param {object} options
   * @param {string} options.folder the folder's absolute path
   * @param {string} options.suffix what the name of every listed file ends with (`_operation.js`)
   * @param {boolean} [options.defaultExport] each file's class is its default export, rather than
   *   exported under the file's name (`create_folder_operation.js` exports `CreateFolderOperation`)
   */
  constructor ({ folder, suffix, defaultExport = false }) {
    this.#folder = folder
    this.#suffix = suffix
    this.#defaultExport = defaultExport
  }

  /** Writes the folder's index.js, unless it already lists every file. */
  write () {
    const files = readdirSync(this.#folder)
      .filter((file) => file.endsWith(this.#suffix) && !file.startsWith(BASE_CLASS_PREFIX))
      .sort()
    writeIfChanged(join(this.#folder, INDEX), HEADER + files.map((file) => this.#exportLine(file)).join(''))
  }

  /**
   * Writes the index again whenever a file is added to or removed from the folder.
   *
   * @returns {import('node:fs').FSWatcher} closed to stop watching
   */
  watch () {
    return watch(this.#folder, () => this.write())
  }

  #exportLine (file) {
    const exported = this.#defaultExport ? 'default' : pascalCase(file.slice(0, -'.js'.length))
    return `export { ${exported} as ${pascalCase(file.slice(0, -this.#suffix.length))} } from './${file}'\n`
  }
}

/**
 * A folder of registries, one per subfolder: `src/components/` and its
 * namespaces (`common/`). Writes each subfolder's index, and its own index
 * re-exports every one as a namespace named after its folder.
 *
 * @example
 * new Namespaces({ folder: '/…/src/components', suffix: '_controller.js', defaultExport: true }).write()
 * // components/index.js:        export * as Common from './common/index.js'
 * // components/common/index.js: export { default as Icon } from './icon_controller.js'
 */
export class Namespaces {
  /** @type {string} */
  #folder
  /** @type {string} */
  #suffix
  /** @type {boolean} */
  #defaultExport

  /**
   * @param {object} options
   * @param {string} options.folder the folder's absolute path
   * @param {string} options.suffix as Registry's, for every subfolder
   * @param {boolean} [options.defaultExport] as Registry's, for every subfolder
   */
  constructor ({ folder, suffix, defaultExport = false }) {
    this.#folder = folder
    this.#suffix = suffix
    this.#defaultExport = defaultExport
  }

  /** Writes every subfolder's index and the folder's own, unless they already list every file. */
  write () {
    const namespaces = readdirSync(this.#folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort()
    namespaces.forEach((namespace) => this.#registryOf(namespace).write())
    writeIfChanged(join(this.#folder, INDEX), HEADER + namespaces.map((namespace) => `export * as ${pascalCase(namespace)} from './${namespace}/${INDEX}'\n`).join(''))
  }

  /**
   * Writes the indexes again whenever a file or a namespace is added or removed.
   *
   * @returns {import('node:fs').FSWatcher} closed to stop watching
   */
  watch () {
    return watch(this.#folder, { recursive: true }, () => this.write())
  }

  #registryOf (namespace) {
    return new Registry({ folder: join(this.#folder, namespace), suffix: this.#suffix, defaultExport: this.#defaultExport })
  }
}

const source = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))

/** Every registry of the code base. */
const REGISTRIES = [
  new Registry({ folder: source('lib/remarkable_cloud/web_api/graphql/operations'), suffix: '_operation.js' }),
  new Namespaces({ folder: source('components'), suffix: '_controller.js', defaultExport: true }),
  new Namespaces({ folder: source('app/managers'), suffix: '_manager.js' })
]

/** Writes the index of every registry. */
export const writeRegistries = () => REGISTRIES.forEach((registry) => registry.write())

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeRegistries()
  if (process.argv.includes('--watch')) REGISTRIES.forEach((registry) => registry.watch())
}
