import { ConfigurationRefused } from '../../../../src/app/events/configurations/configuration_refused.js'
import { ConfigurationSaved } from '../../../../src/app/events/configurations/configuration_saved.js'
import { SaveConfiguration } from '../../../../src/app/events/configurations/save_configuration.js'
import { SaveManager } from '../../../../src/app/managers/configurations/save_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { handled, useEmptyDatabase } from '../../../support/managers.js'

const SITE = 'arxiv.org'
const OTHER_SITE = 'example.org'
const FOLDER_PATH = '/Private papers'

const siteValues = (overrides = {}) => ({ kind: 'site', site: SITE, folderPath: FOLDER_PATH, ...overrides })
const brokenRules = refused => refused.validationErrors.map(({ field, rule }) => ({ field, rule }))
const saveFromPopup = configuration => new SaveConfiguration({ configuration }, { sender: 'popup' })
const stored = async () => (await DownloadConfiguration.search()).map(configuration => configuration.toObject())

async function storedSite (overrides = {}) {
  const configuration = new DownloadConfiguration(siteValues(overrides))
  await configuration.save()
  return configuration
}

describe('SaveManager', () => {
  beforeEach(async () => {
    await useEmptyDatabase(['downloadConfigurations'])
  })

  describe('#run', () => {
    test("saves a new website's configuration and replies with it, with its id", async () => {
      const { reply } = await handled(SaveManager, saveFromPopup(siteValues({ acceptedFormats: ['pdf'] })))

      expect(reply).toBeInstanceOf(ConfigurationSaved)
      expect(reply.configuration).toEqual({ ...siteValues({ acceptedFormats: ['pdf'] }), id: expect.any(String), sizeLimit: null })
      expect((await DownloadConfiguration.find(reply.configuration.id)).toObject()).toEqual(reply.configuration)
    })

    test("saves the default's folder, limit and formats", async () => {
      const { id } = await DownloadConfiguration.default()
      const changes = { folderPath: FOLDER_PATH, sizeLimit: 1_000_000, acceptedFormats: ['epub'] }

      const { reply } = await handled(SaveManager, saveFromPopup({ id, kind: 'default', site: null, ...changes }))

      expect(reply).toBeInstanceOf(ConfigurationSaved)
      expect((await DownloadConfiguration.default()).toObject()).toEqual({ id, kind: 'default', site: null, ...changes })
    })

    test("saves a website's changes and keeps its kind, whatever kind is sent", async () => {
      const { id } = await storedSite()

      const { reply } = await handled(SaveManager, saveFromPopup({ id, kind: 'default', site: OTHER_SITE, folderPath: '/Elsewhere' }))

      expect(reply).toBeInstanceOf(ConfigurationSaved)
      expect(await DownloadConfiguration.find(id)).toMatchObject({ kind: 'site', site: OTHER_SITE, folderPath: '/Elsewhere' })
    })

    test.each([
      ['an invalid folder', { folderPath: 'Papers' }, { field: 'folderPath', rule: 'folderPathIsAbsolute' }],
      ['no format', { acceptedFormats: [] }, { field: 'acceptedFormats', rule: 'acceptedFormatsAreNotEmpty' }]
    ])('refuses %s, and changes nothing stored', async (_, changes, rule) => {
      const { id } = await storedSite()
      const before = await stored()

      const { reply } = await handled(SaveManager, saveFromPopup({ ...siteValues(changes), id }))

      expect(reply).toBeInstanceOf(ConfigurationRefused)
      expect(brokenRules(reply)).toEqual([rule])
      expect(await stored()).toEqual(before)
    })

    test('refuses a website that has a configuration already, and stores nothing', async () => {
      await storedSite()
      const before = await stored()

      const { reply } = await handled(SaveManager, saveFromPopup(siteValues({ site: `www.${SITE}` })))

      expect(reply).toBeInstanceOf(ConfigurationRefused)
      expect(brokenRules(reply)).toEqual([{ field: 'site', rule: 'siteIsUnique' }])
      expect(await stored()).toEqual(before)
    })

    test('refuses a second default', async () => {
      await DownloadConfiguration.default()

      const { reply } = await handled(SaveManager, saveFromPopup({ kind: 'default', folderPath: FOLDER_PATH }))

      expect(reply).toBeInstanceOf(ConfigurationRefused)
      expect(brokenRules(reply)).toEqual([{ field: null, rule: 'isTheOnlyDefault' }])
    })

    test('refuses an id with no configuration', async () => {
      const { reply } = await handled(SaveManager, saveFromPopup({ ...siteValues(), id: 'unknown-id' }))

      expect(reply).toBeInstanceOf(ConfigurationRefused)
      expect(brokenRules(reply)).toEqual([{ field: 'id', rule: 'exists' }])
      expect(await stored()).toEqual([])
    })

    test('logs, and refuses, with no website name nor folder path', async () => {
      await storedSite()

      const unknown = await handled(SaveManager, saveFromPopup({ ...siteValues(), id: 'unknown-id' }))
      const taken = await handled(SaveManager, saveFromPopup(siteValues()))

      const said = [unknown, taken].flatMap(({ reply, logs }) => [...logs, JSON.stringify(reply.payload)]).join('\n')

      expect(unknown.logs).toHaveLength(1)
      expect(said).not.toContain(SITE)
      expect(said).not.toContain(FOLDER_PATH)
    })
  })
})
