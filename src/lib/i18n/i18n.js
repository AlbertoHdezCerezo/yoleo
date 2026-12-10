import { UnsupportedLanguageError } from './errors.js'

/** The languages YoLeo speaks (PR-2), reMarkable's own. */
export const LANGUAGES = Object.freeze(['en', 'de', 'fr', 'es'])

/** The language every translation file has, and the one a missing text falls back to. */
export const DEFAULT_LANGUAGE = 'en'

/**
 * The page's language, one for every view in it, as Rails' `I18n.locale`:
 * components read it themselves, through their translations, and no caller
 * passes it. The page sets it before its first render (a template is
 * synchronous, the stored profile is not); a change tells every subscriber,
 * the layout, which renders the page again in place (PR-1). See "Translations"
 * in docs/design/components.md.
 *
 * @example
 * I18n.use(I18n.languageFor(navigator.languages))
 * I18n.language // 'de', for a browser in German
 */
export class I18n {
  /** @type {string} */
  static #language = DEFAULT_LANGUAGE
  /** @type {Set<(language: string) => void>} */
  static #subscribers = new Set()

  /** @returns {string} the page's language, one of LANGUAGES */
  static get language () {
    return this.#language
  }

  /**
   * Makes the language the page's, and tells every subscriber when it changed.
   *
   * @param {string} language
   * @throws {UnsupportedLanguageError} when it is not one of LANGUAGES
   */
  static use (language) {
    this.#validateLanguageIsSupported(language)
    if (language === this.#language) return

    this.#language = language
    this.#subscribers.forEach(subscriber => subscriber(language))
  }

  /**
   * The first of the user's languages YoLeo speaks, by its language alone
   * (`de-AT` is `de`); English when it speaks none of them.
   *
   * @example
   * I18n.languageFor(['pt-BR', 'es-MX', 'en-US']) // 'es'
   *
   * @param {ReadonlyArray<string>} preferred BCP 47 tags, most preferred first, as `navigator.languages`
   * @returns {string} one of LANGUAGES
   */
  static languageFor (preferred) {
    return preferred.map(tag => new Intl.Locale(tag).language).find(language => LANGUAGES.includes(language)) ?? DEFAULT_LANGUAGE
  }

  /**
   * @param {(language: string) => void} subscriber called with the new language after each change
   * @returns {() => void} ends the subscription
   */
  static subscribe (subscriber) {
    this.#subscribers.add(subscriber)
    return () => this.#subscribers.delete(subscriber)
  }

  /** @param {string} language */
  static #validateLanguageIsSupported (language) {
    if (!LANGUAGES.includes(language)) {
      throw new UnsupportedLanguageError({ message: `YoLeo has no "${language}": it speaks ${LANGUAGES.join(', ')}`, language })
    }
  }
}
