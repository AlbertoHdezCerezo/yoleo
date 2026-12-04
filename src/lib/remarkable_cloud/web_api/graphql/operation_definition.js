/** @typedef {typeof import('./nodes/base_node.js').BaseNode} NodeClass */

/**
 * @typedef {object} ValidationContext what an input rule may need to check
 * @property {import('./client.js').GraphqlClient} graphqlClient sends the operations a rule needs
 * @property {typeof import('./operations_registry.js').OperationsRegistry} operations every operation YoLeo sends
 */

/**
 * @typedef {object} InputValidation a rule an operation's input must meet before it is sent
 * @property {(input: object, context: ValidationContext) => Promise<void> | void} validate
 *   throws `BaseApi.ArgumentError` when the input breaks the rule
 */

/**
 * @typedef {object} ResultValidation a rule the result must meet
 * @property {(result: object, input: object) => void} validate throws `WebApi.ProtocolError` when the result breaks it
 */

/**
 * Everything an operation declares in its static block: whether it is a
 * query or a mutation, its name, the endpoint it calls and its arguments,
 * how its input becomes variables, what it returns, when its data means
 * signed out, and the rules its input and its result must meet. The DSL
 * (GraphqlOperationDefinitionDsl) writes it; GraphqlOperation reads it.
 *
 * @example
 * const definition = new OperationDefinition()
 * definition.declareOperation('query', 'Document')
 * definition.declareEndpoint('document', { id: 'String!' })
 * definition.declareReturns(DocumentNode, { nullable: true })
 */
export class OperationDefinition {
  /** @type {'query' | 'mutation' | undefined} */
  type
  /** @type {string | undefined} its name, as in its text (`'CreateFolder'`) */
  name
  /** @type {string | undefined} the server's function it calls; in GraphQL terms, its root field (`'createFolder'`) */
  endpoint
  /** @type {Record<string, string>} the endpoint's arguments and their GraphQL types */
  arguments = {}
  /** @type {(input: object) => object} its variables, from its input */
  variables = (input) => input
  /** @type {NodeClass | undefined} the node the endpoint answers */
  returns
  /** @type {boolean} whether null is a valid answer */
  nullable = false
  /** @type {(data: object) => boolean} whether its data means YoLeo is signed out */
  signedOutWhen = () => false
  /** @type {InputValidation[]} */
  validations = []
  /** @type {ResultValidation[]} */
  resultValidations = []

  /**
   * @returns {OperationDefinition} a copy to add to without changing this one, for a subclass
   */
  copy () {
    const copy = Object.assign(new OperationDefinition(), this)
    copy.arguments = { ...this.arguments }
    copy.validations = [...this.validations]
    copy.resultValidations = [...this.resultValidations]
    return copy
  }

  /**
   * @param {'query' | 'mutation'} type the first word of its text
   * @param {string} name
   */
  declareOperation (type, name) {
    this.type = type
    this.name = name
  }

  /**
   * @param {string} endpoint
   * @param {Record<string, string>} [endpointArguments]
   */
  declareEndpoint (endpoint, endpointArguments = {}) {
    this.endpoint = endpoint
    this.arguments = { ...endpointArguments }
  }

  /** @param {(input: object) => object} variables */
  declareVariables (variables) {
    this.variables = variables
  }

  /**
   * @param {NodeClass} Node
   * @param {{ nullable?: boolean }} [options]
   */
  declareReturns (Node, { nullable = false } = {}) {
    this.returns = Node
    this.nullable = nullable
  }

  /** @param {(data: object) => boolean} signedOutWhen */
  declareSignedOutWhen (signedOutWhen) {
    this.signedOutWhen = signedOutWhen
  }

  /** @param {InputValidation} rule */
  declareValidation (rule) {
    this.validations.push(rule)
  }

  /** @param {ResultValidation} rule */
  declareResultValidation (rule) {
    this.resultValidations.push(rule)
  }
}
