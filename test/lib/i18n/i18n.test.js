import { jest } from '@jest/globals'
import { DEFAULT_LANGUAGE, I18n, UnsupportedLanguageError } from '../../../src/lib/i18n/index.js'

afterEach(() => {
  I18n.use(DEFAULT_LANGUAGE)
})

describe('I18n', () => {
  describe('.language', () => {
    test('is English until a page uses another', () => {
      expect(I18n.language).toBe('en')
    })
  })

  describe('.use', () => {
    test('makes the language the page\'s', () => {
      I18n.use('de')

      expect(I18n.language).toBe('de')
    })

    test('refuses a language YoLeo doesn\'t speak, and keeps the current one', () => {
      I18n.use('fr')

      expect(() => I18n.use('pt')).toThrow(UnsupportedLanguageError)
      expect(I18n.language).toBe('fr')
    })
  })

  describe('.languageFor', () => {
    test('is the first of the user\'s languages YoLeo speaks, by its language alone', () => {
      expect(I18n.languageFor(['pt-BR', 'es-MX', 'de-DE'])).toBe('es')
      expect(I18n.languageFor(['fr'])).toBe('fr')
    })

    test('is English when YoLeo speaks none of them', () => {
      expect(I18n.languageFor(['pt-BR', 'ja'])).toBe('en')
      expect(I18n.languageFor([])).toBe('en')
    })
  })

  describe('.subscribe', () => {
    test('tells the subscriber each new language, after it is the page\'s', () => {
      const heard = []
      const unsubscribe = I18n.subscribe(language => heard.push([language, I18n.language]))

      I18n.use('es')
      I18n.use('es')
      I18n.use('en')
      unsubscribe()

      expect(heard).toEqual([['es', 'es'], ['en', 'en']])
    })

    test('stops telling it once the subscription ends', () => {
      const subscriber = jest.fn()
      I18n.subscribe(subscriber)()

      I18n.use('de')

      expect(subscriber).not.toHaveBeenCalled()
    })
  })
})
