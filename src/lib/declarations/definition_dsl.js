import { DeclarationError } from './errors.js'
import { extend } from './extend.js'
import { duplicatesIn } from './support.js'

/**
 * Builds a library's DSL: a mixin of static members that writes what a class
 * declares in its `static {}` block into the class's definition. It merges
 * the declaration sets (plain objects of methods, each writing into
 * `this.definition`) and adds the `definition` getter: one definition per
 * class, where the first class with the mixin starts with
 * `new Definition(Class)` and each subclass with a copy of its parent's
 * (`parentDefinition.copy(Subclass)`), so a subclass adds to it without
 * changing the parent.
 *
 * @example
 * export const StageDefinitionDsl = definitionDsl(StageDefinition, {
 *   named (name) { this.definition.declareName(name) }
 * })
 *
 * class BaseStage { static { extend(this, StageDefinitionDsl) } }
 * class CheckStage extends BaseStage { static { this.named('check') } }
 * CheckStage.definition.name // 'check'
 *
 * @param {new (owner: Function) => { copy: (owner: Function) => object }} Definition the class of the definitions
 * @param {...object} declarationSets
 * @returns {object} the mixin, for a base class to extend itself with (`extend`)
 * @throws {DeclarationError} when two declaration sets, or a set and the getter, define the same member
 */
export function definitionDsl (Definition, ...declarationSets) {
  const definitions = new WeakMap()
  const dsl = {
    /** @returns {object} what this class declares, its parent's declarations included */
    get definition () {
      if (!definitions.has(this)) {
        const inherited = Object.getPrototypeOf(this).definition
        definitions.set(this, inherited ? inherited.copy(this) : new Definition(this))
      }
      return definitions.get(this)
    }
  }

  membersMustBeUnique(Definition, [dsl, ...declarationSets])
  declarationSets.forEach(declarationSet => extend(dsl, declarationSet))
  return dsl
}

/**
 * @param {Function} Definition
 * @param {object[]} sets
 * @throws {DeclarationError} naming the first member defined twice
 */
function membersMustBeUnique (Definition, sets) {
  duplicatesIn(sets.flatMap(set => Object.getOwnPropertyNames(set))).forEach(name => {
    throw new DeclarationError({
      message: `${Definition.name}: the DSL defines "${name}" twice`,
      owner: Definition.name
    })
  })
}
