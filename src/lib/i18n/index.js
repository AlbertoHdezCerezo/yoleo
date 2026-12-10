// What pages and components read: the page's language and the translation
// files. translation_files.js, which compiles the files with Node, is only
// for scripts/registries.js and stays out of the browser's bundle.
export { DEFAULT_LANGUAGE, I18n, LANGUAGES } from './i18n.js'
export { Translations } from './translations.js'
export { I18nError, MissingArgumentError, MissingTranslationError, TranslationFileError, UnsupportedLanguageError } from './errors.js'
