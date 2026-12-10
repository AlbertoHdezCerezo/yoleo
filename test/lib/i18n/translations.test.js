import {
  DEFAULT_LANGUAGE,
  I18n,
  MissingArgumentError,
  MissingTranslationError,
  TranslationFileError,
  Translations
} from '../../../src/lib/i18n/index.js'

const translations = new Translations({
  en: {
    title: 'Configurations',
    cloud: { connected: 'reMarkable cloud: connected', noAccess: 'reMarkable cloud: no access' },
    siteHasOne: '%{site} already has a configuration.',
    size: '%{megabytes} MB',
    sites: { zero: 'No sites', one: '%{count} site', other: '%{count} sites' },
    shownOf: '%{shown} of %{total}',
    sitesWithoutOther: { one: '%{count} site' },
    links: { one: '%{count} link', other: '%{count} links' }
  },
  de: {
    title: 'Konfigurationen',
    cloud: { connected: 'reMarkable-Cloud: verbunden' },
    sites: { one: '%{count} Website', other: '%{count} Websites' }
  },
  fr: {
    sites: { one: '%{count} site', many: '%{count} de sites', other: '%{count} sites' }
  }
}, { source: 'app/components/configurations/configurations_section.yml' })

afterEach(() => {
  I18n.use(DEFAULT_LANGUAGE)
})

describe('Translations', () => {
  describe('constructor', () => {
    test('refuses a file with no English', () => {
      expect(() => new Translations({ de: { title: 'Konfigurationen' } })).toThrow(TranslationFileError)
    })

    test('refuses a language YoLeo doesn\'t speak, naming it and the file', () => {
      const build = () => new Translations({ en: { title: 'Configurations' }, pt: { title: 'Configurações' } }, { source: 'section.yml' })

      expect(build).toThrow(TranslationFileError)
      expect(build).toThrow(expect.objectContaining({ language: 'pt', source: 'section.yml' }))
    })

    test('refuses a value that is neither a text nor a group of keys, naming its key', () => {
      const build = () => new Translations({ en: { limits: { size: 100 } } })

      expect(build).toThrow(TranslationFileError)
      expect(build).toThrow(expect.objectContaining({ language: 'en', key: 'limits.size' }))
    })

    test('refuses a language that is a text instead of a group of keys', () => {
      expect(() => new Translations({ en: 'Configurations' })).toThrow(TranslationFileError)
    })
  })

  describe('#t', () => {
    test('is the key\'s text in the page\'s language, nested keys dot-separated', () => {
      I18n.use('de')

      expect(translations.t('title')).toBe('Konfigurationen')
      expect(translations.t('cloud.connected')).toBe('reMarkable-Cloud: verbunden')
    })

    test('is the English text when the language has none at the key', () => {
      I18n.use('de')

      expect(translations.t('cloud.noAccess')).toBe('reMarkable cloud: no access')
      expect(translations.t('siteHasOne', { site: 'arxiv.org' })).toBe('arxiv.org already has a configuration.')
    })

    test('is the English text when the language has no file of its own', () => {
      I18n.use('es')

      expect(translations.t('title')).toBe('Configurations')
    })

    test('puts the arguments the text names in it', () => {
      expect(translations.t('siteHasOne', { site: 'arxiv.org' })).toBe('arxiv.org already has a configuration.')
      expect(translations.t('shownOf', { shown: 'one', total: 'four' })).toBe('one of four')
    })

    test('writes a number in the language\'s conventions', () => {
      expect(translations.t('size', { megabytes: 1234.5 })).toBe('1,234.5 MB')

      I18n.use('de')
      expect(translations.t('size', { megabytes: 1234.5 })).toBe('1.234,5 MB')
    })

    test('picks a plural\'s text by count, with the language\'s plural rules', () => {
      expect(translations.t('sites', { count: 1 })).toBe('1 site')
      expect(translations.t('sites', { count: 1234 })).toBe('1,234 sites')

      I18n.use('fr')
      // French says "1,5 site", singular, and "1 000 000 de sites", with a category of its own
      expect(translations.t('sites', { count: 1.5 })).toBe('1,5 site')
      expect(translations.t('sites', { count: 1000000 })).toBe('1 000 000 de sites')
    })

    test('picks an English plural\'s text with English rules on a page in another language', () => {
      I18n.use('fr')
      // French's own rules would say "one" for 0, which English says "other"
      expect(translations.t('links', { count: 0 })).toBe('0 links')
    })

    test('picks zero for no count when the plural has it, other otherwise', () => {
      expect(translations.t('sites', { count: 0 })).toBe('No sites')

      I18n.use('de')
      expect(translations.t('sites', { count: 0 })).toBe('0 Websites')
    })

    test('raises when neither the language nor English has a text at the key', () => {
      I18n.use('de')
      const translate = () => translations.t('cloud.checking')

      expect(translate).toThrow(MissingTranslationError)
      expect(translate).toThrow(expect.objectContaining({ key: 'cloud.checking', language: 'de' }))
    })

    test('raises when the key is a group of keys, not a text', () => {
      expect(() => translations.t('cloud')).toThrow(MissingTranslationError)
    })

    test('raises when a plural has neither the count\'s category nor other', () => {
      expect(() => translations.t('sitesWithoutOther', { count: 4 })).toThrow(MissingTranslationError)
    })

    test('raises when a plural is given no count', () => {
      const translate = () => translations.t('sites')

      expect(translate).toThrow(MissingArgumentError)
      expect(translate).toThrow(expect.objectContaining({ key: 'sites', argument: 'count' }))
    })

    test('raises when the text names an argument not given', () => {
      const translate = () => translations.t('shownOf', { shown: 1 })

      expect(translate).toThrow(MissingArgumentError)
      expect(translate).toThrow(expect.objectContaining({ key: 'shownOf', argument: 'total' }))
    })
  })
})
