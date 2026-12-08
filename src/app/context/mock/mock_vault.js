import { DATABASE_STORES, DATABASE_VERSION } from '../../../background/database_schema.js'
import { BaseModel } from '../../../lib/model/index.js'
import { Database } from '../../../lib/storage/index.js'

/** Story vaults are named apart from the extension's own, `yoleo`. */
const NAME_PREFIX = 'yoleo-story-'

/**
 * A vault of its own for one story: a fresh IndexedDB database with the
 * extension's stores, seeded with the fixtures through the models' `save`,
 * and set as the one every model reads and writes. Page managers then
 * return the seeded models in the story as in the extension
 * (docs/design/managers.md#managers-that-run-in-the-page).
 *
 * @example
 * const vault = await MockVault.open({ fixtures: MockFixtures.sample() })
 * await Managers.Configurations.List.call() // the seeded configurations
 * await vault.delete()
 */
export class MockVault {
  /** @type {Database} */
  #database

  /**
   * Opens a database no other story uses, sets it with
   * `BaseModel.useDatabase` and saves the fixtures in it.
   *
   * @param {object} options
   * @param {import('./mock_fixtures.js').MockFixtures} options.fixtures what to seed it with
   * @param {IDBFactory} [options.indexedDB] the browser's by default
   * @returns {Promise<MockVault>}
   * @throws {import('../errors.js').ContextError} when a fixture does not validate
   */
  static async open ({ fixtures, indexedDB = globalThis.indexedDB }) {
    const name = `${NAME_PREFIX}${crypto.randomUUID()}`
    const database = await Database.open({ name, version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB })
    BaseModel.useDatabase(database)
    try {
      await fixtures.save()
    } catch (error) {
      // Nothing would delete it otherwise: no vault is returned
      await database.delete()
      throw error
    }
    return new MockVault(database)
  }

  /**
   * Use `MockVault.open`.
   *
   * @param {Database} database
   */
  constructor (database) {
    this.#database = database
  }

  /**
   * Deletes the database with everything the story saved in it.
   *
   * @returns {Promise<void>}
   */
  async delete () {
    await this.#database.delete()
  }
}
