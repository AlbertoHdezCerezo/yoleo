/**
 * Looks a property up the prototype chain without reading it, so a getter
 * (a model's `errors`, Stimulus's `identifier`) is never called on a
 * prototype.
 *
 * @example
 * propertyDescriptorOf(Download.prototype, 'nameHasNoSlash')?.value // the method
 *
 * @param {object | null} object
 * @param {string} name
 * @returns {PropertyDescriptor | undefined}
 */
export function propertyDescriptorOf (object, name) {
  if (object === null) return undefined
  return Object.getOwnPropertyDescriptor(object, name) ?? propertyDescriptorOf(Object.getPrototypeOf(object), name)
}

/**
 * @example
 * duplicatesIn(['id', 'name', 'id', 'id']) // ['id']
 *
 * @template T
 * @param {T[]} values
 * @returns {T[]} each value that appears more than once, once, in the order of its second appearance
 */
export function duplicatesIn (values) {
  return [...new Set(values.filter((value, index) => values.indexOf(value) !== index))]
}
