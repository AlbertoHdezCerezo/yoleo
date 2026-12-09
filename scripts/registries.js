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
import { join, relative, sep } from 'node:path'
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

// The files of a folder that are members of its registry, in name order: those ending with the suffix,
// except its base class.
const membersOf = (folder, suffix) => readdirSync(folder)
  .filter((file) => file.endsWith(suffix) && !file.startsWith(BASE_CLASS_PREFIX))
  .sort()

const exportLine = (file, suffix, defaultExport) => {
  const exported = defaultExport ? 'default' : pascalCase(file.slice(0, -'.js'.length))
  return `export { ${exported} as ${pascalCase(file.slice(0, -suffix.length))} } from './${file}'\n`
}

const namespaceLine = (name, folder) => `export * as ${name} from '${folder}/${INDEX}'\n`

// The path to import another folder by, from a folder's index: '../../lib/ui_framework/components'.
const relativeImport = (from, to) => {
  const path = relative(from, to).split(sep).join('/')
  return path.startsWith('.') ? path : `./${path}`
}

/** Raised when a registry's index cannot be written as its files are named. */
export class RegistryError extends Error {
  name = 'RegistryError'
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
 */
export class Registry {
  /** @type {string} */
  #folder
  /** @type {string} */
  #suffix

  /**
   * @param {object} options
   * @param {string} options.folder the folder's absolute path
   * @param {string} options.suffix what the name of every listed file ends with (`_operation.js`)
   */
  constructor ({ folder, suffix }) {
    this.#folder = folder
    this.#suffix = suffix
  }

  /** Writes the folder's index.js, unless it already lists every file. */
  write () {
    const lines = membersOf(this.#folder, this.#suffix).map((file) => exportLine(file, this.#suffix, false))
    writeIfChanged(join(this.#folder, INDEX), HEADER + lines.join(''))
  }

  /**
   * Writes the index again whenever a file is added to or removed from the folder.
   *
   * @returns {import('node:fs').FSWatcher} closed to stop watching
   */
  watch () {
    return watch(this.#folder, () => this.write())
  }
}

/**
 * A tree of registries: every folder in it, at any depth, is a namespace.
 * A folder's index re-exports its members, as a Registry's does, and every
 * subfolder that holds a member, at any depth, as a namespace named after
 * it; a folder without one (`mixins/`) is left out. So
 * `surfaces/manager/sections/downloads_section_controller.js` is
 * `Surfaces.Manager.Sections.DownloadsSection`.
 *
 * The tree's own folder has no name: its subfolders are the namespaces at
 * the top (`src/components/` gives `Common`, `Downloads`, …), and files
 * at its top level are left out, since they would have no namespace. Other roots
 * join it under a namespace of their own name, so the files at their top
 * level belong to that namespace (`Ui.Button`), and the tree's index
 * re-exports them too: one index for everything.
 *
 * @example
 * new Namespaces({ folder: '/…/src/components', suffix: '_controller.js', defaultExport: true }).write()
 * // components/index.js:        export * as Common from './common/index.js'
 * // components/common/index.js: export { default as Icon } from './icon_controller.js'
 *
 * new Namespaces({ folder: '/…/app/components', suffix: '_controller.js', defaultExport: true, roots: { Ui: '/…/ui_framework/components' } }).write()
 * // app/components/index.js:        export * as Surfaces from './surfaces/index.js'
 * //                                 export * as Ui from '../../lib/ui_framework/components/index.js'
 * // ui_framework/components/index.js: export { default as Button } from './button_controller.js'
 */
export class Namespaces {
  /** @type {string} */
  #folder
  /** @type {string} */
  #suffix
  /** @type {boolean} */
  #defaultExport
  /** @type {Record<string, string>} */
  #roots

  /**
   * @param {object} options
   * @param {string} options.folder the folder's absolute path
   * @param {string} options.suffix what the name of every listed file ends with (`_controller.js`)
   * @param {boolean} [options.defaultExport] each file's class is its default export, rather than
   *   exported under the file's name (`start_manager.js` exports `StartManager`)
   * @param {Record<string, string>} [options.roots] the absolute path of every other root, by the
   *   name of the namespace it is re-exported as (`{ Ui: '/…/ui_framework/components' }`)
   */
  constructor ({ folder, suffix, defaultExport = false, roots = {} }) {
    this.#folder = folder
    this.#suffix = suffix
    this.#defaultExport = defaultExport
    this.#roots = roots
  }

  /**
   * Writes the index of every folder in the tree and in its other roots, unless it already lists every file.
   *
   * @throws {RegistryError} when two exports of one index would share a name: a member and a folder
   *   (`forms_controller.js` next to `forms/`), or another root and a folder (`roots: { Ui }` next to `ui/`)
   */
  write () {
    Object.values(this.#roots).forEach((root) => this.#writeFolder(root, { members: true, roots: [] }))
    this.#writeFolder(this.#folder, { members: false, roots: Object.entries(this.#roots) })
  }

  /**
   * Writes the indexes again whenever a file or a folder is added or removed, in the tree or in its other roots.
   *
   * @returns {import('node:fs').FSWatcher[]} each closed to stop watching
   */
  watch () {
    return [this.#folder, ...Object.values(this.#roots)].map((folder) => watch(folder, { recursive: true }, () => this.write()))
  }

  // `members`: whether the folder's own files are listed (not at the top of the tree); `roots`: [name, folder] of
  // each other root to re-export.
  #writeFolder (folder, { members, roots }) {
    const files = members ? membersOf(folder, this.#suffix) : []
    const namespaces = this.#namespacesIn(folder)
    const names = [
      ...files.map((file) => pascalCase(file.slice(0, -this.#suffix.length))),
      ...namespaces.map(pascalCase),
      ...roots.map(([name]) => name)
    ]
    const clash = names.find((name, position) => names.indexOf(name) !== position)
    if (clash) throw new RegistryError(`${folder}'s index would export ${clash} twice: rename the file, folder or root`)

    namespaces.forEach((namespace) => this.#writeFolder(join(folder, namespace), { members: true, roots: [] }))
    writeIfChanged(join(folder, INDEX), HEADER + [
      ...files.map((file) => exportLine(file, this.#suffix, this.#defaultExport)),
      ...namespaces.map((namespace) => namespaceLine(pascalCase(namespace), `./${namespace}`)),
      ...roots.map(([name, root]) => namespaceLine(name, relativeImport(folder, root)))
    ].join(''))
  }

  // The subfolders that hold a member, at any depth, in name order.
  #namespacesIn (folder) {
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && this.#holdsMembers(join(folder, entry.name)))
      .map(({ name }) => name)
      .sort()
  }

  #holdsMembers (folder) {
    return membersOf(folder, this.#suffix).length > 0 || this.#namespacesIn(folder).length > 0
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
