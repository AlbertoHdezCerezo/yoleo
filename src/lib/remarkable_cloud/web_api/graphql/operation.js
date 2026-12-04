import { queryText } from './query_builder.js'

/** @typedef {typeof import('./nodes/base_node.js').BaseNode} NodeClass */

/**
 * @typedef {object} InputValidation a rule an operation's input must meet before it is sent
 * @property {(input: object, context: { graphqlClient: import('./client.js').GraphqlClient }) => Promise<void> | void} validate
 *   throws `BaseApi.ArgumentError` when the input breaks the rule
 */

/**
 * @typedef {object} ResultValidation a rule the result must meet
 * @property {(result: object, input: object) => void} validate throws `WebApi.ProtocolError` when the result breaks it
 */

/**
 * @typedef {object} OperationDeclaration
 * @property {string} field the root field it asks for (`'createFolder'`)
 * @property {Record<string, string>} [arguments] the field's arguments and their GraphQL types; none unless given
 * @property {(input: object) => object} [variables] its variables, from its input; the input as is unless given
 * @property {NodeClass} returns the node the field answers
 * @property {boolean} [nullable] whether null is a valid answer; otherwise null is a ProtocolError
 * @property {(data: object) => boolean} [signedOutWhen] whether its `data` means YoLeo is signed out; never, unless given
 * @property {InputValidation[]} [validations] run in order before it is sent
 * @property {ResultValidation[]} [resultValidations] run on its result
 */

/**
 * One GraphQL query or mutation of the web app's API, as a declaration: its
 * root field, arguments, what it returns, and the rules its input and its
 * result must meet. Its text is generated from them. Every operation YoLeo
 * uses is in the `OperationsRegistry`.
 *
 * Most operations show that YoLeo is signed out with an `UNAUTHENTICATED`
 * error, which `OperationResponse` sees by itself. A read may answer as if
 * nothing were there instead (`User` answers `{ user: null }`), so such an
 * operation says how to tell with `signedOutWhen`.
 *
 * @example
 * static DOCUMENT = GraphqlOperation.query('Document', {
 *   field: 'document',
 *   arguments: { id: 'String!' },
 *   returns: DocumentNode,
 *   nullable: true
 * })
 * const node = await graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
 */
export class GraphqlOperation {
  /** @type {(input: object) => object} */
  #variables
  /** @type {(data: object) => boolean} */
  #signedOutWhen
  /** @type {InputValidation[]} */
  #validations
  /** @type {ResultValidation[]} */
  #resultValidations

  /**
   * A query: an operation that reads.
   *
   * @param {string} name its name (`'Folders'`)
   * @param {OperationDeclaration} declaration
   * @returns {GraphqlOperation}
   */
  static query (name, declaration) {
    return new GraphqlOperation({ type: 'query', name, ...declaration })
  }

  /**
   * A mutation: an operation whose field belongs to GraphQL's `Mutation` type.
   *
   * @param {string} name its name (`'CreateFolder'`)
   * @param {OperationDeclaration} declaration
   * @returns {GraphqlOperation}
   */
  static mutation (name, declaration) {
    return new GraphqlOperation({ type: 'mutation', name, ...declaration })
  }

  /**
   * @param {{ type: 'query' | 'mutation', name: string } & OperationDeclaration} attributes
   */
  constructor ({
    type,
    name,
    field,
    arguments: fieldArguments = {},
    variables = (input) => input,
    returns,
    nullable = false,
    signedOutWhen = () => false,
    validations = [],
    resultValidations = []
  }) {
    /** @type {string} its name, as in its text */
    this.name = name
    /** @type {string} the root field it asks for */
    this.field = field
    /** @type {NodeClass} the node the field answers */
    this.returns = returns
    /** @type {boolean} whether null is a valid answer */
    this.nullable = nullable
    /** @type {string} its text, generated from its field, arguments and returns */
    this.text = queryText({ type, name, field, arguments: fieldArguments, returns })
    this.#variables = variables
    this.#signedOutWhen = signedOutWhen
    this.#validations = validations
    this.#resultValidations = resultValidations
  }

  /**
   * The body of the request that sends this operation: a JSON array holding
   * it alone, as the web app sends it.
   *
   * @param {object} input the operation's input
   * @returns {string}
   */
  bodyFor (input) {
    return JSON.stringify([{ operationName: this.name, variables: this.#variables(input), query: this.text }])
  }

  /**
   * Runs its input validations in order, and stops at the first that fails.
   *
   * @param {object} input
   * @param {{ graphqlClient: import('./client.js').GraphqlClient }} context what a rule may need to check
   * @returns {Promise<void>}
   * @throws {import('../../base_api/errors.js').ArgumentError} when the input breaks a rule
   */
  async validateInput (input, context) {
    await this.#validations.reduce(async (previous, rule) => {
      await previous
      await rule.validate(input, context)
    }, undefined)
  }

  /**
   * Runs its result validations.
   *
   * @param {object} result what the operation answered, read
   * @param {object} input what was sent
   * @throws {import('../errors.js').ProtocolError} when the result breaks a rule
   */
  validateResult (result, input) {
    this.#resultValidations.forEach((rule) => rule.validate(result, input))
  }

  /**
   * Whether the operation's `data` means YoLeo is signed out.
   *
   * @param {object} data the `data` of its answer
   * @returns {boolean}
   */
  isSignedOut (data) {
    return this.#signedOutWhen(data)
  }
}
