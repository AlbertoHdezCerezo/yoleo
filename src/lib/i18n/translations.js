import { MissingArgumentError, MissingTranslationError, TranslationFileError } from './errors.js'
import { DEFAULT_LANGUAGE, I18n, LANGUAGES } from './i18n.js'

/** The keys of a plural: `Intl.PluralRules`' categories, and `zero`, which English and others have no category for. */
const PLURAL_KEYS = Object.freeze(['zero', 'one', 'two', 'few', 'many', 'other'])

/** `%{name}` in a text: the argument of that name goes there. */
const ARGUMENT = /%\{(\w+)\}/g

/** @type {Map<string, Intl.NumberFormat>} each language's number format, made once */
const numberFormats = new Map()
/** @type {Map<string, Intl.PluralRules>} each language's plural rules, made once */
const pluralRules = new Map()

/**
 * A text, or a plural's texts by category, or a group of keys.
 *
 * @typedef {string | { [key: string]: TranslationTree }} TranslationTree
 */

/**
 * One translation file's texts, by language, read in the page's language
 * (`I18n.language`), as a component's sidecar translations in Rails'
 * ViewComponent. A file is compiled from YAML by scripts/registries.js
 * (translation_files.js), which builds it to check it; a component declares
 * it with `this.translations(translations)` and prints it with `this.t()`.
 * See "Translations" in docs/design/components.md.
 *
 * A text names its arguments as `%{name}`; a number is written in the
 * language's conventions (CU-1). A plural is a group whose keys are
 * `Intl.PluralRules`' categories, and optionally `zero`: `count` picks one.
 * A text missing in the page's language is read in English.
 *
 * @example
 * const translations = new Translations({ en: { sites: { zero: 'No sites', one: '%{count} site', other: '%{count} sites' } } })
 * translations.t('sites', { count: 1234 }) // '1,234 sites'
 */
export class Translations {
  /** @type {Record<string, TranslationTree>} */
  #texts
  /** @type {string} */
  #source

  /**
   * @param {Record<string, TranslationTree>} texts each language's texts, English always
   * @param {{ source?: string }} [options] the file they come from, which the errors name
   * @throws {TranslationFileError} when English is missing, a language is not one YoLeo speaks, or a text is not a
   *   string
   */
  constructor (texts, { source = 'translations' } = {}) {
    this.#texts = texts
    this.#source = source
    this.#validateEnglishIsThere()
    this.#validateLanguagesAreSupported()
    this.#validateTextsAreStrings()
  }

  /**
   * The key's text in the page's language, or in English when the language
   * has none, with its arguments in it.
   *
   * @example
   * translations.t('cloud.connected')                    // 'reMarkable cloud: connected'
   * translations.t('siteHasOne', { site: 'arxiv.org' })  // 'arxiv.org already has a configuration.'
   *
   * @param {string} key dot-separated: `sections.downloads`
   * @param {Record<string, unknown>} [args] the arguments its text names; `count` picks a plural's text
   * @returns {string}
   * @throws {MissingTranslationError} when neither the language nor English has a text at the key
   * @throws {MissingArgumentError} when a plural is given no `count`, or its text names an argument not given
   */
  t (key, args = {}) {
    const language = I18n.language
    // a plural is read with the rules of the language its texts are in, which is English when the page's has none
    const textLanguage = this.#lookUp(language, key) === undefined ? DEFAULT_LANGUAGE : language
    const text = this.#textOf(key, textLanguage, args)
    return text.replaceAll(ARGUMENT, (_, name) => this.#format(name, args, key, language))
  }

  /**
   * @param {string} language
   * @param {string} key
   * @returns {TranslationTree | undefined} what the language has at the key
   */
  #lookUp (language, key) {
    return key.split('.').reduce((tree, part) => (typeof tree === 'object' ? tree[part] : undefined), this.#texts[language])
  }

  /**
   * @param {string} key
   * @param {string} language the one its text is read in
   * @param {Record<string, unknown>} args
   * @returns {string} the text, or the plural's text for `count`
   */
  #textOf (key, language, args) {
    const found = this.#lookUp(language, key)
    if (typeof found === 'string') return found
    if (found === undefined || !isPlural(found)) {
      throw new MissingTranslationError({ message: `${this.#source}: no text at "${key}" in ${I18n.language} nor in ${DEFAULT_LANGUAGE}`, key, language: I18n.language, source: this.#source })
    }
    if (args.count === undefined) {
      throw new MissingArgumentError({ message: `${this.#source}: "${key}" is a plural and needs a count`, key, argument: 'count', source: this.#source })
    }

    const category = args.count === 0 && found.zero !== undefined ? 'zero' : pluralRulesFor(language).select(args.count)
    const text = found[category] ?? found.other
    if (text === undefined) {
      throw new MissingTranslationError({ message: `${this.#source}: "${key}" has no "${category}" nor "other" in ${language}`, key, language, source: this.#source })
    }
    return text
  }

  /**
   * @param {string} name
   * @param {Record<string, unknown>} args
   * @param {string} key
   * @param {string} language
   * @returns {string} the argument, a number in the language's conventions
   */
  #format (name, args, key, language) {
    const value = args[name]
    if (value === undefined) {
      throw new MissingArgumentError({ message: `${this.#source}: "${key}" needs %{${name}}`, key, argument: name, source: this.#source })
    }
    return typeof value === 'number' ? numberFormatFor(language).format(value) : String(value)
  }

  #validateEnglishIsThere () {
    if (this.#texts[DEFAULT_LANGUAGE] === undefined) {
      throw new TranslationFileError({ message: `${this.#source}: has no ${DEFAULT_LANGUAGE}, which every file has`, source: this.#source })
    }
  }

  #validateLanguagesAreSupported () {
    const language = Object.keys(this.#texts).find(language => !LANGUAGES.includes(language))
    if (language !== undefined) {
      throw new TranslationFileError({ message: `${this.#source}: "${language}" is not one of ${LANGUAGES.join(', ')}`, language, source: this.#source })
    }
  }

  #validateTextsAreStrings () {
    const [language, key] = Object.entries(this.#texts)
      .flatMap(([language, tree]) => keysNotStrings(tree).map(key => [language, key]))
      .at(0) ?? []
    if (language !== undefined) {
      throw new TranslationFileError({ message: `${this.#source}: ${language} "${key}" is not a text`, language, key, source: this.#source })
    }
  }
}

/**
 * @param {TranslationTree} tree
 * @param {string} [prefix]
 * @returns {string[]} the keys whose value is neither a text nor a group of keys
 */
function keysNotStrings (tree, prefix = '') {
  if (typeof tree !== 'object' || tree === null) return [prefix]
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`
    return typeof value === 'string' ? [] : keysNotStrings(value, path)
  })
}

/**
 * @param {{ [key: string]: TranslationTree }} group
 * @returns {boolean} whether its keys are a plural's, every one a text
 */
function isPlural (group) {
  return Object.entries(group).every(([key, value]) => PLURAL_KEYS.includes(key) && typeof value === 'string')
}

/**
 * @param {string} language
 * @returns {Intl.NumberFormat}
 */
function numberFormatFor (language) {
  if (!numberFormats.has(language)) numberFormats.set(language, new Intl.NumberFormat(language))
  return numberFormats.get(language)
}

/**
 * @param {string} language
 * @returns {Intl.PluralRules}
 */
function pluralRulesFor (language) {
  if (!pluralRules.has(language)) pluralRules.set(language, new Intl.PluralRules(language))
  return pluralRules.get(language)
}
