import { definitionDsl } from '../../declarations/index.js'
import { Attribute } from '../attribute.js'
import { ModelDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a model class: the declarations
 * a model makes in its `static {}` block, each written into the class's
 * definition (`this.definition`). BaseModel extends itself with it.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.attribute('name', String, { required: true })
 *     this.validates('nameHasNoSlash', { attribute: 'name' })
 *   }
 *
 *   nameHasNoSlash () { return !this.name.includes('/') }
 * }
 */
export const ModelDefinitionDsl = definitionDsl(ModelDefinition, {
  /**
   * Declares the vault store the model's records live in, by id. The model
   * gets an `id` attribute, a `String` that `save()` gives it the first time.
   *
   * @param {string} name one of the stores the database was opened with
   */
  storedIn (name) {
    this.definition.declareStore(name)
    this.definition.declareAttribute(new Attribute('id', String))
  },

  /**
   * Declares one attribute, read and written as `model.<name>`.
   *
   * @param {string} name
   * @param {import('../attribute.js').AttributeType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   */
  attribute (name, type, options) {
    this.definition.declareAttribute(new Attribute(name, type, options))
  },

  /**
   * Declares rules of the model's own, each an instance method named after
   * the rule that returns false when the model breaks it.
   *
   * @example
   * this.validates('nameHasNoSlash', 'nameIsShort', { attribute: 'name' })
   *
   * @param {...(string | { attribute?: string })} rules the rules' names, then, optionally, the attribute their errors
   *   point at; without it, the errors are about the whole model
   */
  validates (...rules) {
    const options = typeof rules.at(-1) === 'object' ? rules.pop() : {}
    this.definition.declareValidations(rules, options)
  }
})
