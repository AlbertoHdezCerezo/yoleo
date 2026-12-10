import { IDBFactory } from 'fake-indexeddb'
import { readdirSync } from 'node:fs'

import { DATABASE_STORES, openDatabase } from '../../../src/app/models/database_schema.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Log, Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'

const MODELS = new URL('../../../src/app/models/', import.meta.url)

/** @returns {Promise<Array<typeof BaseModel>>} every model `src/app/models/` exports */
async function appModels () {
  const files = readdirSync(MODELS).filter(file => file.endsWith('.js'))
  // One after another: Jest's VM modules can evaluate a module before linking it when parallel imports share a
  // cycle (attempt.js and download.js import each other).
  const modules = await files.reduce(async (imported, file) => [...await imported, await import(new URL(file, MODELS))], Promise.resolve([]))
  return modules.flatMap(exports => Object.values(exports)).filter(exported => exported.prototype instanceof BaseModel)
}

describe('DATABASE_STORES', () => {
  test('holds the store of every model in src/app/models/, and the logs\' store', async () => {
    const stores = [...await appModels(), Log].map(model => model.definition.storeName).filter(store => store !== null)

    expect(stores).not.toHaveLength(0)
    stores.forEach(store => expect(DATABASE_STORES).toContain(store))
  })
})

describe('openDatabase', () => {
  test('opens a database with every store', async () => {
    const database = await openDatabase({ indexedDB: new IDBFactory(), logger: new Logger({ store: new MemoryLogStore() }) })

    const contents = await Promise.all(DATABASE_STORES.map(store => database.store(store).all()))

    expect(contents).toEqual(DATABASE_STORES.map(() => []))
  })

  test('logs an error, by its name only, when the database cannot open', async () => {
    const store = new MemoryLogStore()
    const indexedDB = { open: () => { throw new DOMException('refused for private-fixture', 'SecurityError') } }

    await expect(openDatabase({ indexedDB, logger: new Logger({ store }) })).rejects.toBeDefined()

    const [log] = store.list()
    expect(log.level).toBe('error')
    expect(log.content).not.toContain('private-fixture')
  })
})
