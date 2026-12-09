import { readdirSync } from 'node:fs'

import { DATABASE_STORES } from '../../../src/app/models/database_schema.js'
import { BaseModel } from '../../../src/lib/models/index.js'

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
  test('holds the store of every model in src/app/models/', async () => {
    const stores = (await appModels()).map(model => model.definition.storeName).filter(store => store !== null)

    expect(stores).not.toHaveLength(0)
    stores.forEach(store => expect(DATABASE_STORES).toContain(store))
  })
})
