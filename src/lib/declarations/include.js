/** The hook a mixin may have, called with the class once its members are copied; not copied itself. */
const INCLUDED_HOOK = 'included'

/**
 * Includes a mixin in a class, as Ruby's `include` does with a module, where
 * `extend` is Ruby's `extend`: the mixin's members become the class's
 * instance members, its getters and setters kept as getters and setters.
 * Then, if the mixin has an `included(target)` method, it is called with the
 * class, to declare what the mixin needs (an association, a callback) in the
 * class's definition. A class includes a mixin in its static block.
 *
 * @example
 * class Attempt extends BaseModel {
 *   static {
 *     this.storedIn('attempts')
 *     include(this, Loggable) // attempt.logger(), and Loggable.included(Attempt) declares its logs
 *   }
 *
 *   loggerContext () { return { attempt: this.number } }
 * }
 *
 * @param {Function} target the class to copy the members onto
 * @param {object} mixin its instance members, and an optional `included(target)`
 */
export function include (target, mixin) {
  const { [INCLUDED_HOOK]: hook, ...members } = Object.getOwnPropertyDescriptors(mixin)
  Object.defineProperties(target.prototype, members)
  hook?.value.call(mixin, target)
}
