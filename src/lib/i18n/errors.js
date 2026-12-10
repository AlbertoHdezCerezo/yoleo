/**
 * Base class of the errors the i18n library raises. The message is the
 * human-readable explanation; every other field passed in (the key, the
 * language, the translation file…) is copied onto the error so callers and
 * tests can inspect it.
 */
export class I18nError extends Error {
  /**
   * @param {{ message: string } & Record<string, unknown>} details
   */
  constructor ({ message, ...details }) {
    super(message)
    Object.assign(this, details)
  }
}
// Set on the prototype rather than read from the constructor, so the names
// survive minification.
I18nError.prototype.name = 'I18nError'

/** A language YoLeo has no translations for. */
export class UnsupportedLanguageError extends I18nError {}
UnsupportedLanguageError.prototype.name = 'UnsupportedLanguageError'

/** A translation file that breaks a rule: no English, a language YoLeo doesn't have, a text that isn't a string. */
export class TranslationFileError extends I18nError {}
TranslationFileError.prototype.name = 'TranslationFileError'

/** A key with no text in the current language nor in English. */
export class MissingTranslationError extends I18nError {}
MissingTranslationError.prototype.name = 'MissingTranslationError'

/** An argument a text names (`%{site}`, a plural's `count`) that the caller didn't give. */
export class MissingArgumentError extends I18nError {}
MissingArgumentError.prototype.name = 'MissingArgumentError'
