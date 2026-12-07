import { definitionDsl, Field, ValidationsDsl } from '../../declarations/index.js'
import { ModelDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a model class: the declarations
 * a model makes in its `static {}` block, each written into the class's
 * definition (`this.definition`). `validates` comes from the declarations
 * library's ValidationsDsl. BaseModel extends itself with it.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.attribute('name', String, { required: true })
 *     this.validates('nameHasNoSlash', { field: 'name' })
 *   }
 *
 *   nameHasNoSlash () { return !this.name.includes('/') }
 * }
 */
export const ModelDefinitionDsl = definitionDsl(ModelDefinition, ValidationsDsl, {
  /**
   * Declares the vault store the model's records live in, by id. The model
   * gets an `id` attribute, a `String` that `save()` gives it the first time.
   *
   * @param {string} name one of the stores the database was opened with
   */
  storedIn (name) {
    this.definition.declareStore(name)
    this.definition.fields.declare(new Field('id', String))
  },

  /**
   * Declares one attribute, read and written as `model.<name>`.
   *
   * @param {string} name
   * @param {import('../../declarations/field.js').FieldType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   * @param {(value: unknown) => unknown} [options.normalize] turns each value set into the one kept, when the model
   *   is built and when the attribute is assigned (`site => site.toLowerCase()`); never called with `null` or `undefined`
   */
  attribute (name, type, options) {
    this.definition.fields.declare(new Field(name, type, options))
  }
})
