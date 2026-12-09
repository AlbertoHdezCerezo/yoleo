/**
 * @param {unknown} value
 * @returns {boolean} whether the value is not there: `null` or `undefined`
 */
export function isMissing (value) {
  return value === null || value === undefined
}
