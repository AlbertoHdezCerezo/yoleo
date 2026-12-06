import { duplicatesIn } from './support.js'

/**
 * The fields a definition declares, in declared order: a model's attributes,
 * an event's fields.
 *
 * @example
 * const fields = new Fields()
 * fields.declare(new Field('name', String, { required: true }))
 * fields.declares('name') // true
 * fields.validateDeclarations(definition)
 */
export class Fields {
  /** @type {import('./field.js').Field[]} */
  #fields = []

  /** @param {import('./field.js').Field} field */
  declare (field) {
    this.#fields.push(field)
  }

  /** @returns {import('./field.js').Field[]} in declared order */
  get all () {
    return this.#fields
  }

  /**
   * @param {string} name
   * @returns {boolean} whether a field of that name is declared
   */
  declares (name) {
    return this.#fields.some(field => field.name === name)
  }

  /** @returns {Fields} a copy to add to without changing this one */
  copy () {
    const copy = new Fields()
    copy.#fields = [...this.#fields]
    return copy
  }

  /**
   * Validates the declarations: no name declared twice, then each field's
   * own declaration.
   *
   * @param {import('./base_definition.js').BaseDefinition} definition the definition declaring them, which raises the error
   * @throws {import('./errors.js').DeclarationError} naming the owner and the field
   */
  validateDeclarations (definition) {
    this.#namesMustBeUnique(definition)
    this.#fields.forEach(field => field.validateDeclaration(definition))
  }

  #namesMustBeUnique (definition) {
    duplicatesIn(this.#fields.map(field => field.name))
      .forEach(name => definition.raiseDslDeclarationErrorWith(`field "${name}" is declared twice`))
  }
}
