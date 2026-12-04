/** @typedef {typeof import('./nodes/base_node.js').BaseNode} NodeClass */
/** @typedef {import('./validators/base_validator.js').BaseValidator} BaseValidator */

/**
 * Everything an operation declares in its static block: whether it is a
 * query or a mutation, its name, the endpoint it calls and its arguments,
 * how its input becomes variables, what it returns, when its data means
 * signed out, and its validators. The DSL (GraphqlOperationDefinitionDsl)
 * writes it; GraphqlOperation reads it.
 *
 * @example
 * const definition = new OperationDefinition()
 * definition.declareOperation('query', 'Document')
 * definition.declareEndpoint('document', { id: 'String!' })
 * definition.declareReturns(DocumentNode, { nullable: true })
 */
export class OperationDefinition {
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
  /** @type {NodeClass | undefined} */
  #returns
  /** @type {boolean} */
  #nullable = false
  /** @type {(data: object) => boolean} */
  #signedOutWhen = () => false
  /** @type {BaseValidator[]} */
  #validators = []

  /**
   * @returns {OperationDefinition} a copy to add to without changing this one, for a subclass
   */
  copy () {
    const copy = new OperationDefinition()
    copy.#type = this.#type
    copy.#name = this.#name
    copy.#endpoint = this.#endpoint
    copy.#arguments = { ...this.#arguments }
    copy.#variables = this.#variables
    copy.#returns = this.#returns
    copy.#nullable = this.#nullable
    copy.#signedOutWhen = this.#signedOutWhen
    copy.#validators = [...this.#validators]
    return copy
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

  /** @type {NodeClass | undefined} the node the endpoint answers */
  get returns () {
    return this.#returns
  }

  /** @type {boolean} whether null is a valid answer */
  get nullable () {
    return this.#nullable
  }

  /** @type {(data: object) => boolean} whether its data means YoLeo is signed out */
  get signedOutWhen () {
    return this.#signedOutWhen
  }

  /** @type {BaseValidator[]} its validators, in the order declared */
  get validators () {
    return [...this.#validators]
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
   * @param {NodeClass} Node
   * @param {{ nullable?: boolean }} [options]
   */
  declareReturns (Node, { nullable = false } = {}) {
    this.#returns = Node
    this.#nullable = nullable
  }

  /** @param {(data: object) => boolean} signedOutWhen */
  declareSignedOutWhen (signedOutWhen) {
    this.#signedOutWhen = signedOutWhen
  }

  /** @param {BaseValidator} validator */
  declareValidator (validator) {
    this.#validators.push(validator)
  }
}
