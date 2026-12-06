/**
 * Extends a class with a mixin, as Ruby's `extend` does with a module: the
 * mixin's members become the class's static members, its getters and setters
 * kept as getters and setters (spreading or `Object.assign` would read them
 * once instead). Base classes extend themselves with their library's DSL in
 * their static block.
 *
 * @example
 * export class BaseStage {
 *   static { extend(this, StageDefinitionDsl) }
 * }
 *
 * @param {object} target the class (or object) to copy the members onto
 * @param {object} mixin
 */
export function extend (target, mixin) {
  Object.defineProperties(target, Object.getOwnPropertyDescriptors(mixin))
}
