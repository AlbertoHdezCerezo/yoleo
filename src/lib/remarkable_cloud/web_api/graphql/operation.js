import { GraphqlOperationDefinitionDsl } from './mixins/graphql_operation_definition_dsl.js'
import { queryText } from './query_builder.js'

/**
 * The base class of every GraphQL query or mutation of the web app's API.
 * An operation is a subclass that declares itself in its `static {}` block
 * (with the GraphqlOperationDefinitionDsl mixin): the endpoint it calls, its arguments,
 * what it returns, and the rules its input and its result must meet. Its text
 * is generated from them. Operations are never instantiated: the
 * `GraphqlClient` runs the classes, and every one YoLeo uses is in the
 * `OperationsRegistry`.
 *
 * Most operations show that YoLeo is signed out with an `UNAUTHENTICATED`
 * error, which `OperationResponse` sees by itself. A read may answer as if
 * nothing were there instead (`User` answers `{ user: null }`), so such an
 * operation says how to tell with `signedOutWhen`.
 *
 * @example
 * export class DocumentOperation extends GraphqlOperation {
 *   static {
 *     this.query('Document')
 *     this.endpoint('document', { id: 'String!' })
 *     this.returns(DocumentNode, { nullable: true })
 *   }
 * }
 * const node = await graphqlClient.run(DocumentOperation, { id })
 */
export class GraphqlOperation {
  static {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(GraphqlOperationDefinitionDsl))
  }

  /** @type {string} its name, as in its text and in the logs (`'CreateFolder'`) */
  static get operationName () {
    return this.definition.name
  }

  /** @type {string} its text, generated from its endpoint, arguments and what it returns */
  static get text () {
    const { type, name, endpoint, arguments: endpointArguments, returns } = this.definition
    return queryText({ type, name, endpoint, arguments: endpointArguments, returns })
  }

  /**
   * The body of the request that sends this operation: a JSON array holding
   * it alone, as the web app sends it.
   *
   * @param {object} input the operation's input
   * @returns {string}
   */
  static bodyFor (input) {
    return JSON.stringify([{ operationName: this.operationName, variables: this.definition.variables(input), query: this.text }])
  }

  /**
   * Runs its input validations in order, and stops at the first that fails.
   *
   * @param {object} input
   * @param {import('./operation_definition.js').ValidationContext} context what a rule may need to check
   * @returns {Promise<void>}
   * @throws {import('../../base_api/errors.js').ArgumentError} when the input breaks a rule
   */
  static async validateInput (input, context) {
    await this.definition.validations.reduce(async (previous, rule) => {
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
  static validateResult (result, input) {
    this.definition.resultValidations.forEach((rule) => rule.validate(result, input))
  }

  /**
   * Whether the operation's `data` means YoLeo is signed out.
   *
   * @param {object} data the `data` of its answer
   * @returns {boolean}
   */
  static isSignedOut (data) {
    return this.definition.signedOutWhen(data)
  }
}
