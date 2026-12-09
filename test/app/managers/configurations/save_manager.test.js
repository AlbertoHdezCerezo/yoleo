import { IDBFactory } from 'fake-indexeddb'

import { SaveManager } from '../../../../src/app/managers/configurations/save_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database, RecordNotFoundError } from '../../../../src/lib/storage/index.js'

const SITE = 'arxiv.org'
const OTHER_SITE = 'example.org'
const FOLDER_PATH = '/Private papers'

const siteValues = (overrides = {}) => ({ kind: 'site', site: SITE, folderPath: FOLDER_PATH, ...overrides })
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const stored = async () => (await DownloadConfiguration.search()).map(configuration => configuration.toObject())

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

async function storedSite (overrides = {}) {
  const configuration = new DownloadConfiguration(siteValues(overrides))
  await configuration.save()
  return configuration
}

describe('SaveManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  })

  describe('.call', () => {
    test("saves a new website's configuration", async () => {
      const configuration = await SaveManager.call(siteValues({ acceptedFormats: ['pdf'] }))

      expect(configuration.errors).toEqual([])
      expect((await DownloadConfiguration.find(configuration.id)).toObject())
        .toEqual({ ...siteValues({ acceptedFormats: ['pdf'] }), id: configuration.id, sizeLimit: null })
    })

    test("saves the default's folder, limit and formats", async () => {
      const { id } = await DownloadConfiguration.default()
      const changes = { folderPath: FOLDER_PATH, sizeLimit: 1_000_000, acceptedFormats: ['epub'] }

      const configuration = await SaveManager.call({ id, kind: 'default', site: null, ...changes })

      expect(configuration.errors).toEqual([])
      expect((await DownloadConfiguration.default()).toObject()).toEqual({ id, kind: 'default', site: null, ...changes })
    })

    test("saves a website's changes and keeps its kind, whatever kind is sent", async () => {
      const { id } = await storedSite()

      const configuration = await SaveManager.call({ id, kind: 'default', site: OTHER_SITE, folderPath: '/Elsewhere' })

      expect(configuration.errors).toEqual([])
      expect(await DownloadConfiguration.find(id)).toMatchObject({ kind: 'site', site: OTHER_SITE, folderPath: '/Elsewhere' })
    })

    test.each([
      ['an invalid folder', { folderPath: 'Papers' }, { field: 'folderPath', rule: 'folderPathIsAbsolute' }],
      ['no format', { acceptedFormats: [] }, { field: 'acceptedFormats', rule: 'acceptedFormatsAreNotEmpty' }]
    ])('does not save %s, and says why', async (_, changes, rule) => {
      const { id } = await storedSite()
      const before = await stored()

      const configuration = await SaveManager.call({ ...siteValues(changes), id })

      expect(brokenRules(configuration)).toEqual([rule])
      expect(await stored()).toEqual(before)
    })

    test('does not save a website that has a configuration already, and says why', async () => {
      await storedSite()
      const before = await stored()

      const configuration = await SaveManager.call(siteValues({ site: `www.${SITE}` }))

      expect(brokenRules(configuration)).toEqual([{ field: 'site', rule: 'siteIsUnique' }])
      expect(await stored()).toEqual(before)
    })

    test('does not save a second default', async () => {
      await DownloadConfiguration.default()

      const configuration = await SaveManager.call({ kind: 'default', folderPath: FOLDER_PATH })

      expect(brokenRules(configuration)).toEqual([{ field: null, rule: 'isTheOnlyDefault' }])
    })

    test('raises a RecordNotFoundError for an id with no configuration, naming no website nor folder', async () => {
      const error = await rejectionOf(SaveManager.call({ ...siteValues(), id: 'unknown-id' }))

      expect(error).toBeInstanceOf(RecordNotFoundError)
      expect(error.message).not.toContain(SITE)
      expect(error.message).not.toContain(FOLDER_PATH)
      expect(await stored()).toEqual([])
    })
  })
})
