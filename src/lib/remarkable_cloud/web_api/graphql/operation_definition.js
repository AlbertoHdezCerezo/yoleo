/** @typedef {import('./nodes/node_definition.js').FieldType} FieldType */

/**
 * Everything an operation declares in its static block: whether it is a
 * query or a mutation, its name, the endpoint it calls and its arguments,
 * how its input becomes variables, what it returns, and when its data means
 * signed out. The DSL (GraphqlOperationDefinitionDsl) writes it;
 * GraphqlOperation reads it.
 *
 * @example
 * const definition = new OperationDefinition(DocumentOperation)
 * definition.declareOperation('query', 'Document')
 * definition.declareEndpoint('document', { id: 'String!' })
 * definition.declareReturns(DocumentNode, { nullable: true })
 */
export class OperationDefinition {
  /** @type {Function} */
  #owner
  /** @type {'query' | 'mutation' | undefined} */
  #type
  /** @type {string | undefined} */
  #name
  /** @type {string | undefined} */
  #endpoint
  /** @type {Record<string, string>} */
  #arguments = {}
  /** @type {(input: object) => object} */
  #variables = (input) => input
  /** @type {FieldType | undefined} */
  #returns
  /** @type {boolean} */
  #nullable = false
  /** @type {boolean} */
  #union = false
  /** @type {(data: object) => boolean} */
  #signedOutWhen = () => false

  /**
   * @param {Function} owner the operation class the definition belongs to
   */
  constructor (owner) {
    this.#owner = owner
  }

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {OperationDefinition} a copy to add to without changing this one
   */
  copy (owner) {
    const copy = new OperationDefinition(owner)
    copy.#type = this.#type
    copy.#name = this.#name
    copy.#endpoint = this.#endpoint
    copy.#arguments = { ...this.#arguments }
    copy.#variables = this.#variables
    copy.#returns = this.#returns
    copy.#nullable = this.#nullable
    copy.#union = this.#union
    copy.#signedOutWhen = this.#signedOutWhen
    return copy
  }

  /** @type {Function} the operation class the definition belongs to */
  get owner () {
    return this.#owner
  }

  /** @type {'query' | 'mutation' | undefined} the first word of its text */
  get type () {
    return this.#type
  }

  /** @type {string | undefined} its name, as in its text (`'CreateFolder'`) */
  get name () {
    return this.#name
  }

  /** @type {string | undefined} the server's function it calls; in GraphQL terms, its root field (`'createFolder'`) */
  get endpoint () {
    return this.#endpoint
  }

  /** @type {Record<string, string>} the endpoint's arguments and their GraphQL types */
  get arguments () {
    return { ...this.#arguments }
  }

  /** @type {(input: object) => object} its variables, from its input */
  get variables () {
    return this.#variables
  }

  /** @type {FieldType | undefined} what the endpoint answers: a node, or a plain value's type (`String`) */
  get returns () {
    return this.#returns
  }

  /** @type {boolean} whether null is a valid answer */
  get nullable () {
    return this.#nullable
  }

  /** @type {boolean} whether the endpoint answers a union, of which its node is one kind */
  get union () {
    return this.#union
  }

  /** @type {(data: object) => boolean} whether its data means YoLeo is signed out */
  get signedOutWhen () {
    return this.#signedOutWhen
  }

  /**
   * @param {'query' | 'mutation'} type the first word of its text
   * @param {string} name
   */
  declareOperation (type, name) {
    this.#type = type
    this.#name = name
  }

  /**
   * @param {string} endpoint
   * @param {Record<string, string>} [endpointArguments]
   */
  declareEndpoint (endpoint, endpointArguments = {}) {
    this.#endpoint = endpoint
    this.#arguments = { ...endpointArguments }
  }

  /** @param {(input: object) => object} variables */
  declareVariables (variables) {
    this.#variables = variables
  }

  /**
   * @param {FieldType} type
   * @param {{ nullable?: boolean, union?: boolean }} [options]
   */
  declareReturns (type, { nullable = false, union = false } = {}) {
    this.#returns = type
    this.#nullable = nullable
    this.#union = union
  }

  /** @param {(data: object) => boolean} signedOutWhen */
  declareSignedOutWhen (signedOutWhen) {
    this.#signedOutWhen = signedOutWhen
  }
}
