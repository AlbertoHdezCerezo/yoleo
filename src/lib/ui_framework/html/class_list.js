/**
 * What ClassList.from and ClassList#merge accept: a space-separated string,
 * a hash of classes to switch on (truthy) or off (falsy), or an array of
 * either. `null` and `undefined` add nothing, and leave a class in a hash as
 * it is.
 *
 * @typedef {string | Record<string, unknown> | null | undefined | ClassInput[]} ClassInput
 */

/**
 * An ordered set of CSS classes, Primer-style: classes are added and
 * switched off, and when lists are merged the last word wins, so a caller's
 * classes, merged last, can switch off a component's own. Overrides are
 * explicit: adding `tw:p-4` does not remove `tw:p-2`.
 *
 * Immutable: `merge` returns a new list.
 *
 * @example
 * const base = ClassList.from('tw:inline-flex tw:shadow-hard')
 * base.merge('tw:w-full').toString()                                    // 'tw:inline-flex tw:shadow-hard tw:w-full'
 * base.merge({ 'tw:shadow-hard': false, 'tw:w-full': true }).toString() // 'tw:inline-flex tw:w-full'
 * ClassList.from(['tw:a', { 'tw:b': true, 'tw:c': false }]).toString()  // 'tw:a tw:b'
 */
export class ClassList {
  /** @type {ReadonlyMap<string, boolean>} class → switched on (true) or off (false), in first-mention order */
  #classes

  /**
   * @param {Map<string, boolean>} classes
   */
  constructor (classes) {
    this.#classes = classes
  }

  /**
   * @param {ClassInput} [input]
   * @returns {ClassList}
   */
  static from (input) {
    return new ClassList(new Map()).merge(input)
  }

  /**
   * Returns a new list with `input` applied on top of this one.
   *
   * @param {ClassInput} input
   * @returns {ClassList}
   */
  merge (input) {
    return new ClassList(new Map([...this.#classes, ...classStates(input)]))
  }

  /** @returns {string} the classes switched on, in order, space-separated */
  toString () {
    return [...this.#classes].filter(([, on]) => on).map(([name]) => name).join(' ')
  }
}

/**
 * Each class `input` names, with whether it is switched on (true) or off
 * (false), in order.
 *
 * @param {ClassInput} input
 * @returns {[string, boolean][]}
 */
function classStates (input) {
  if (input === null || input === undefined) return []
  if (typeof input === 'string') return split(input).map(name => [name, true])
  if (Array.isArray(input)) return input.flatMap(classStates)
  return Object.entries(input)
    .filter(([, on]) => on !== null && on !== undefined)
    .flatMap(([names, on]) => split(names).map(name => [name, Boolean(on)]))
}

/**
 * @param {string} names
 * @returns {string[]}
 */
function split (names) {
  return names.split(/\s+/).filter(Boolean)
}
