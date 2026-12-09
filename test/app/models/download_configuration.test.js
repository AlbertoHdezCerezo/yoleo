import { IDBFactory } from 'fake-indexeddb'

import { DownloadConfiguration } from '../../../src/app/models/download_configuration.js'
import { DefaultDownloadConfigurationError, DomainError } from '../../../src/app/models/errors.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

const SITE = 'arxiv.org'
const OTHER_SITE = 'example.org'
const LINK = 'https://arxiv.org/pdf/1706.03762.pdf'

const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const siteValues = (overrides = {}) => ({ kind: 'site', site: SITE, folderPath: '/Papers', ...overrides })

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

describe('DownloadConfiguration', () => {
  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
  })

  describe('constructor', () => {
    test('starts with no size limit and every format accepted', async () => {
      const configuration = new DownloadConfiguration(siteValues())

      expect(configuration.sizeLimit).toBeNull()
      expect(configuration.acceptedFormats).toBeNull()
      expect(await configuration.validate()).toBe(true)
    })

    test.each(['ArXiv.org', 'www.arxiv.org', 'WWW.ARXIV.ORG'])('names the website %s as arxiv.org', site => {
      expect(new DownloadConfiguration(siteValues({ site })).site).toBe(SITE)
    })

    test('names the website in the same way when it is assigned', () => {
      const configuration = new DownloadConfiguration(siteValues({ site: OTHER_SITE }))
      configuration.site = 'WWW.ArXiv.org'

      expect(configuration.site).toBe(SITE)
    })

    test('keeps a subdomain other than www', () => {
      expect(new DownloadConfiguration(siteValues({ site: 'export.arxiv.org' })).site).toBe('export.arxiv.org')
    })

    test('accepts a limit, some formats and the top level as its folder', async () => {
      const configuration = new DownloadConfiguration(siteValues({ folderPath: '/', sizeLimit: 1_000_000, acceptedFormats: ['pdf', 'epub'] }))

      expect(await configuration.validate()).toBe(true)
    })

    test('requires its kind and its folder', async () => {
      const configuration = new DownloadConfiguration()

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([
        { field: 'kind', rule: 'required' },
        { field: 'folderPath', rule: 'required' }
      ])
    })

    test('allows only the default and site kinds', async () => {
      const configuration = new DownloadConfiguration(siteValues({ kind: 'page' }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([
        { field: 'kind', rule: 'in' },
        { field: 'site', rule: 'siteOnlyForSites' }
      ])
    })

    test.each(['Papers', 'Papers/2026'])('refuses the relative folder %s', async folderPath => {
      const configuration = new DownloadConfiguration(siteValues({ folderPath }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'folderPath', rule: 'folderPathIsAbsolute' }])
    })

    test.each(['/YoLeo//Papers', '/YoLeo/', '//'])('refuses %s, which has a nameless folder', async folderPath => {
      const configuration = new DownloadConfiguration(siteValues({ folderPath }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'folderPath', rule: 'folderPathHasNoEmptyName' }])
    })

    test.each([0, -1, 1.5])('refuses the size limit %s', async sizeLimit => {
      const configuration = new DownloadConfiguration(siteValues({ sizeLimit }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'sizeLimit', rule: 'sizeLimitIsPositive' }])
    })

    test('refuses a format YoLeo does not support', async () => {
      const configuration = new DownloadConfiguration(siteValues({ acceptedFormats: ['pdf', 'docx'] }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'acceptedFormats', rule: 'acceptedFormatsAreSupported' }])
    })

    test('refuses accepting no format at all', async () => {
      const configuration = new DownloadConfiguration(siteValues({ acceptedFormats: [] }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'acceptedFormats', rule: 'acceptedFormatsAreNotEmpty' }])
    })

    test.each(['https://arxiv.org', 'arxiv.org/pdf', 'arxiv.org:8080', 'arxiv org'])('refuses the website %s, which is not a host name', async site => {
      const configuration = new DownloadConfiguration(siteValues({ site }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'site', rule: 'siteIsAHostName' }])
    })

    test('requires a website for a site configuration', async () => {
      const configuration = new DownloadConfiguration(siteValues({ site: null }))

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'site', rule: 'siteIsRequiredForSites' }])
    })

    test('refuses a website on the default', async () => {
      const configuration = new DownloadConfiguration({ kind: 'default', site: SITE, folderPath: '/YoLeo' })

      expect(await configuration.validate()).toBe(false)
      expect(brokenRules(configuration)).toEqual([{ field: 'site', rule: 'siteOnlyForSites' }])
    })

    test('refuses a website that already has a configuration, however it is written', async () => {
      await storedSite()
      const second = new DownloadConfiguration(siteValues({ site: 'WWW.arxiv.org' }))

      expect(await second.validate()).toBe(false)
      expect(brokenRules(second)).toEqual([{ field: 'site', rule: 'siteIsUnique' }])
      expect(JSON.stringify(second.errors[0].toObject())).not.toContain('arxiv')
    })

    test('accepts a stored configuration, which is not a second one of itself', async () => {
      const site = await storedSite()
      const theDefault = await DownloadConfiguration.default()

      expect(await site.validate()).toBe(true)
      expect(await theDefault.validate()).toBe(true)
    })

    test('refuses a second default', async () => {
      await DownloadConfiguration.default()
      const second = new DownloadConfiguration({ kind: 'default', folderPath: '/Other' })

      expect(await second.validate()).toBe(false)
      expect(brokenRules(second)).toEqual([{ field: null, rule: 'isTheOnlyDefault' }])
    })

    test('never puts a website or a folder in a validation error', async () => {
      const configuration = new DownloadConfiguration({ kind: 'default', site: 'arxiv.org/pdf', folderPath: 'Papers//2026' })
      await configuration.validate()

      expect(configuration.errors).toHaveLength(4)
      configuration.errors.forEach(error => {
        expect(JSON.stringify(error.toObject())).not.toContain('arxiv')
        expect(JSON.stringify(error.toObject())).not.toContain('Papers')
      })
    })
  })

  describe('.default', () => {
    test('is created on first use with the folder /YoLeo, no size limit and every format (CO-1)', async () => {
      const configuration = await DownloadConfiguration.default()

      expect(configuration.draft).toBe(false)
      expect(await DownloadConfiguration.find(configuration.id)).toMatchObject({
        kind: 'default',
        site: null,
        folderPath: '/YoLeo',
        sizeLimit: null,
        acceptedFormats: null
      })
    })

    test('is the same record afterwards, with its changes', async () => {
      const first = await DownloadConfiguration.default()
      first.folderPath = '/Reading'
      await first.save()

      const again = await DownloadConfiguration.default()

      expect(again.id).toBe(first.id)
      expect(again.folderPath).toBe('/Reading')
      expect(await DownloadConfiguration.search()).toHaveLength(1)
    })

    test('is stored once when asked for several times at once', async () => {
      const [first, second] = await Promise.all([DownloadConfiguration.default(), DownloadConfiguration.default()])

      expect(second.id).toBe(first.id)
      expect(await DownloadConfiguration.search({ kind: 'default' })).toHaveLength(1)
    })
  })

  describe('.forLink', () => {
    test("is the website's configuration for a link on a configured website (CO-3)", async () => {
      const site = await storedSite()

      expect((await DownloadConfiguration.forLink(LINK)).id).toBe(site.id)
    })

    test('is the same configuration for the website with www.', async () => {
      const site = await storedSite()

      expect((await DownloadConfiguration.forLink('https://www.arxiv.org/abs/1706.03762')).id).toBe(site.id)
    })

    test.each(['https://export.arxiv.org/pdf/1706.03762.pdf', 'https://example.org/a.pdf'])('is the default for %s', async link => {
      await storedSite()

      const configuration = await DownloadConfiguration.forLink(link)

      expect(configuration.kind).toBe('default')
      expect(configuration.folderPath).toBe('/YoLeo')
    })

    test('is the default for a link that is not a URL', async () => {
      await storedSite()

      expect((await DownloadConfiguration.forLink('arxiv.org/pdf/1706.03762.pdf')).kind).toBe('default')
    })
  })

  describe('.forSite', () => {
    test("is the website's configuration, however the website is written", async () => {
      const site = await storedSite()

      expect((await DownloadConfiguration.forSite(SITE)).id).toBe(site.id)
      expect((await DownloadConfiguration.forSite('WWW.arxiv.org')).id).toBe(site.id)
    })

    test('is null for a website with no configuration', async () => {
      await storedSite()

      expect(await DownloadConfiguration.forSite(OTHER_SITE)).toBeNull()
    })
  })

  describe('.sites', () => {
    test("is every website's configuration by the website's name, without the default", async () => {
      await DownloadConfiguration.default()
      const other = await storedSite({ site: OTHER_SITE })
      const site = await storedSite()

      expect((await DownloadConfiguration.sites()).map(({ id }) => id)).toEqual([site.id, other.id])
    })

    test('is empty when no website has one', async () => {
      await DownloadConfiguration.default()

      expect(await DownloadConfiguration.sites()).toEqual([])
    })
  })

  describe('#save', () => {
    test('stores a valid site configuration with its website normalised', async () => {
      const configuration = new DownloadConfiguration(siteValues({ site: 'www.ArXiv.org', acceptedFormats: ['pdf'] }))

      expect(await configuration.save()).toBe(true)
      expect(await DownloadConfiguration.find(configuration.id)).toMatchObject({ site: SITE, acceptedFormats: ['pdf'] })
    })

    test('writes nothing for a second configuration of a website, however it is written, and says why (CO-3)', async () => {
      await storedSite()
      const second = new DownloadConfiguration(siteValues({ site: 'www.arxiv.org' }))

      expect(await second.save()).toBe(false)
      expect(brokenRules(second)).toEqual([{ field: 'site', rule: 'siteIsUnique' }])
      expect(await DownloadConfiguration.search()).toHaveLength(1)
    })

    test('saves a change to a website configuration, which is not a second one', async () => {
      const configuration = await storedSite()
      configuration.sizeLimit = 5_000_000

      expect(await configuration.save()).toBe(true)
      expect((await DownloadConfiguration.find(configuration.id)).sizeLimit).toBe(5_000_000)
    })

    test('refuses moving a configuration to a website that has one', async () => {
      await storedSite()
      const other = await storedSite({ site: OTHER_SITE })
      other.site = SITE

      expect(await other.save()).toBe(false)
      expect(brokenRules(other)).toEqual([{ field: 'site', rule: 'siteIsUnique' }])
      expect((await DownloadConfiguration.find(other.id)).site).toBe(OTHER_SITE)
    })

    test('writes nothing for a second default, and says why', async () => {
      await DownloadConfiguration.default()
      const second = new DownloadConfiguration({ kind: 'default', folderPath: '/Other' })

      expect(await second.save()).toBe(false)
      expect(brokenRules(second)).toEqual([{ field: null, rule: 'isTheOnlyDefault' }])
      expect(await DownloadConfiguration.search({ kind: 'default' })).toHaveLength(1)
    })

    test('keeps the stored values when a change is not valid, and says why (CO-2)', async () => {
      const configuration = await DownloadConfiguration.default()
      configuration.folderPath = 'Reading'
      configuration.sizeLimit = 0

      expect(await configuration.save()).toBe(false)
      expect(brokenRules(configuration)).toEqual([
        { field: 'folderPath', rule: 'folderPathIsAbsolute' },
        { field: 'sizeLimit', rule: 'sizeLimitIsPositive' }
      ])
      expect(await DownloadConfiguration.find(configuration.id)).toMatchObject({ folderPath: '/YoLeo', sizeLimit: null })
    })
  })

  describe('#destroy', () => {
    test("removes a website's configuration: its links follow the default (CO-5)", async () => {
      const site = await storedSite()

      await site.destroy()

      expect(await DownloadConfiguration.forSite(SITE)).toBeNull()
      expect((await DownloadConfiguration.forLink(LINK)).kind).toBe('default')
    })

    test('refuses the default, which stays', async () => {
      const configuration = await DownloadConfiguration.default()

      const error = await rejectionOf(configuration.destroy())

      expect(error).toBeInstanceOf(DefaultDownloadConfigurationError)
      expect(error).toBeInstanceOf(DomainError)
      expect((await DownloadConfiguration.find(configuration.id)).kind).toBe('default')
    })
  })
})
