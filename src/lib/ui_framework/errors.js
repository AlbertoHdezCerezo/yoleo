/**
 * Base class of the errors the UI framework raises; a component's wrong
 * declarations raise the declarations library's DeclarationError instead.
 * The message is the human-readable explanation; every other field passed in (the offending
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

/**
 * A value an attribute definition refuses. The message says only what the
 * value breaks (`expects true or false, got "yes"`): the attribute, which
 * knows its name, turns it into an AttributeError naming itself.
 */
export class IncompatibleValueError extends FrameworkError {}
IncompatibleValueError.prototype.name = 'IncompatibleValueError'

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
