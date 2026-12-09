import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** A temporary folder for a spec to add files to, removed after it. */
export class FixtureFolder {
  /** @type {string} */
  #path = mkdtempSync(join(tmpdir(), 'registry-'))

  /** @returns {string} its absolute path */
  get path () {
    return this.#path
  }

  /** @param {...string} paths empty files to add, under it, their folders created */
  add (...paths) {
    paths.forEach((path) => {
      mkdirSync(join(this.#path, path, '..'), { recursive: true })
      writeFileSync(join(this.#path, path), '')
    })
  }

  /**
   * @param {string} [folder] under it
   * @returns {string} the index.js written in the folder
   */
  index (folder = '') {
    return readFileSync(join(this.#path, folder, 'index.js'), 'utf8')
  }

  remove () {
    rmSync(this.#path, { recursive: true })
  }
}

export const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'
