import { relative, sep } from 'node:path'

/**
 * @param {string} snakeCase `progress_bar`
 * @returns {string} `ProgressBar`
 */
export const pascalCase = (snakeCase) => snakeCase.split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join('')

/**
 * @param {string} from the folder an index is in
 * @param {string} to the folder it imports
 * @returns {string} the path to import `to` by from `from`'s index: `./sections`, `../../lib/ui_framework/components`
 */
export const relativeImport = (from, to) => {
  const path = relative(from, to).split(sep).join('/')
  return path.startsWith('.') ? path : `./${path}`
}
