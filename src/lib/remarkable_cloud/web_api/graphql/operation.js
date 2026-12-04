import { BaseApi } from '../../base_api/base_api.js'
import { ProtocolError } from '../errors.js'
import { GraphqlOperationDefinitionDsl } from './mixins/graphql_operation_definition_dsl.js'
import { queryText } from './query_builder.js'
import { BEFORE_OPERATION_STARTS } from './validators/base_validator.js'

/**
 * The base class of every GraphQL query or mutation of the web app's API.
 * An operation is a subclass that declares itself in its `static {}` block
 * (with the GraphqlOperationDefinitionDsl mixin): the endpoint it calls, its
 * arguments, what it returns, and its validators, which run before the
 * operation starts or after it ends. Its text is generated from them.
 * Operations are never instantiated: the `GraphqlClient` runs the classes,
 * and every one YoLeo uses is in the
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
   * Runs the validators of one moment, in the order declared, and stops at
   * the first that finds something wrong. What the failure means depends on
   * the moment: before the operation starts, the caller asked for something
   * invalid (`BaseApi.ArgumentError`, and nothing is sent); after it ends, the
   * server did something else (`WebApi.ProtocolError`, SH-8).
   *
   * @param {'beforeOperationStarts' | 'afterOperationEnds'} moment `BEFORE_OPERATION_STARTS` or
   *   `AFTER_OPERATION_ENDS`, from `validators/base_validator.js`
   * @param {import('./run_context.js').RunContext} context the run being checked
   * @returns {Promise<void>}
   * @throws {BaseApi.ArgumentError} when a validator fails before the operation starts
   * @throws {ProtocolError} when a validator fails after it ends
   */
  static async validate (moment, context) {
    const failure = await this.definition.validators
      .filter((validator) => validator.constructor.on === moment)
      .reduce(async (found, validator) => (await found) ?? validator.validate(context), undefined)
    if (!failure) return

    const Failure = moment === BEFORE_OPERATION_STARTS ? BaseApi.ArgumentError : ProtocolError
    throw new Failure(`graphql ${this.operationName}: ${failure}`)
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
