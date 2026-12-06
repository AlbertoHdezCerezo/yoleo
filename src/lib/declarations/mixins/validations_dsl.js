/**
 * The declaration of a class's own validation rules, a declaration set to
 * compose into a library's DSL with `definitionDsl`. The definition it
 * writes into owns a `ValidationRules` as `validationRules`.
 *
 * @example
 * export const ModelDefinitionDsl = definitionDsl(ModelDefinition, ValidationsDsl, { storedIn, attribute })
 *
 * class Download extends BaseModel {
 *   static { this.validates('nameHasNoSlash', { field: 'name' }) }
 *
 *   nameHasNoSlash () { return !this.name.includes('/') }
 * }
 */
export const ValidationsDsl = {
  /**
   * Declares rules of the class's own, each an instance method named after
   * the rule that returns false when the instance breaks it.
   *
   * @example
   * this.validates('nameHasNoSlash', 'nameIsShort', { field: 'name' })
   *
   * @param {...(string | { field?: string })} rules the rules' names, then, optionally, the field their errors
   *   point at; without it, the errors are about the whole instance
   */
  validates (...rules) {
    const options = typeof rules.at(-1) === 'object' ? rules.pop() : {}
    this.definition.validationRules.declare(rules, options)
  }
}
