/**
 * Base class of every error the UI framework raises. The message is the
 * human-readable explanation; every other field passed in (the offending
 * attribute, value, tag…) is copied onto the error so callers and tests can
 * inspect it.
 */
export class FrameworkError extends Error {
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
FrameworkError.prototype.name = 'FrameworkError'

/** An invalid attribute name or value. */
export class AttributeError extends FrameworkError {}
AttributeError.prototype.name = 'AttributeError'

/** A component's static block declares something wrong; checked when the component is registered. */
export class DeclarationError extends FrameworkError {}
DeclarationError.prototype.name = 'DeclarationError'

/** A caller passes a component something it does not declare, or a value it refuses. */
export class ArgumentError extends FrameworkError {}
ArgumentError.prototype.name = 'ArgumentError'

/**
 * Short description of a value for error messages: strings are quoted,
 * objects and arrays are named, everything else is printed as is.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function describe (value) {
  if (typeof value === 'string') return `"${value}"`
  if (typeof value === 'function') return 'a function'
  if (Array.isArray(value)) return 'an array'
  if (typeof value === 'object' && value !== null) return 'an object'
  return String(value)
}
