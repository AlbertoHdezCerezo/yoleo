/**
 * The declaration of a class's own validations, a declaration set to
 * compose into a library's DSL with `definitionDsl`. The definition it
 * writes into owns a `Validations` as `validations`.
 *
 * @example
 * export const ModelDefinitionDsl = definitionDsl(ModelDefinition, ValidationsDsl, { storedIn, attribute })
 *
 * class Download extends BaseModel {
 *   static { this.validates('nameHasNoSlash') }
 *
 *   nameHasNoSlash (errors) {
 *     if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash')
 *   }
 * }
 */
export const ValidationsDsl = {
  /**
   * Declares validations of the class's own, each an instance method that
   * reports the rules the instance breaks into the `ValidationErrors` it is
   * given (`errors.add(field, rule)`), or an async one.
   *
   * @example
   * this.validates('nameHasNoSlash', 'succeededHasAttempts')
   *
   * @param {...string} methodNames
   */
  validates (...methodNames) {
    this.definition.validations.declare(methodNames)
  }
}
