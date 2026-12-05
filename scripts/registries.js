#!/usr/bin/env node
// Writes the index.js of every registry: a folder whose files are listed by
// their names instead of by hand, so adding one is adding its file. The
// index files are not committed (.gitignore); they are written on
// `npm install` and before every Jest run. No dependencies.
//
//   node scripts/registries.js
//
// Every toolchain that loads our code (Rspack, Vite, Jest) imports the
// written index as ordinary code: none of their ways of listing files works
// in the others.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const INDEX = 'index.js'
const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'

/** A file in a registry's folder that does not follow its naming convention. */
export class RegistryError extends Error {}

/**
 * A folder of files that each export one class, named after the file:
 * `create_folder_operation.js` exports `CreateFolderOperation`. Its index
 * re-exports every one under its name without the folder's suffix
 * (`CreateFolder`), for callers to import the folder as a namespace.
 *
 * @example
 * new Registry({ folder: '/…/graphql/operations', suffix: '_operation.js' }).write()
 * // import * as Operations from './graphql/operations/index.js'
 * // Operations.CreateFolder === CreateFolderOperation
 */
export class Registry {
  /** @type {string} */
  #folder
  /** @type {string} */
  #suffix

  /**
   * @param {object} options
   * @param {string} options.folder the folder's absolute path
   * @param {string} options.suffix what every file's name ends with (`_operation.js`)
   */
  constructor ({ folder, suffix }) {
    this.#folder = folder
    this.#suffix = suffix
  }

  /**
   * Writes the folder's index.js, unless it already lists every file.
   *
   * @throws {RegistryError} when a file's name does not end with the suffix
   */
  write () {
    const path = join(this.#folder, INDEX)
    const source = this.#source()
    if (this.#currentSource(path) !== source) writeFileSync(path, source)
  }

  #source () {
    const files = readdirSync(this.#folder).filter((file) => file !== INDEX).sort()
    return HEADER + files.map((file) => this.#exportLine(file)).join('')
  }

  #exportLine (file) {
    if (!file.endsWith(this.#suffix)) {
      throw new RegistryError(`${join(this.#folder, file)}: a registry's file must end with ${this.#suffix}`)
    }

    const name = pascalCase(file.slice(0, -this.#suffix.length))
    return `export { ${pascalCase(file.slice(0, -'.js'.length))} as ${name} } from './${file}'\n`
  }

  #currentSource (path) {
    try {
      return readFileSync(path, 'utf8')
    } catch {
      return null // not written yet
    }
  }
}

const pascalCase = (snakeCase) => snakeCase.split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join('')

const source = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))

/** Every registry of the code base. */
const REGISTRIES = [
  new Registry({ folder: source('lib/remarkable_cloud/web_api/graphql/operations'), suffix: '_operation.js' })
]

/** Writes the index of every registry. */
export const writeRegistries = () => REGISTRIES.forEach((registry) => registry.write())

if (process.argv[1] === fileURLToPath(import.meta.url)) writeRegistries()
