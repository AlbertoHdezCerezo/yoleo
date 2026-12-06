import { extend } from '../../../../declarations/index.js'
import { queryText } from '../query_builder.js'
import { OperationDefinitionDsl } from './mixins/operation_definition_dsl.js'

/**
 * The base class of every GraphQL query or mutation of the web app's API.
 * An operation is a subclass that declares itself in its `static {}` block
 * (with the OperationDefinitionDsl mixin): the endpoint it calls, its
 * arguments and what it returns. Its text is generated from them. Operations
 * are never instantiated: the `GraphqlClient` runs the classes. Every
 * `*_operation.js` file next to this one is in the `Operations` registry
 * (`operations/index.js`, written by scripts/registries.js, which leaves this
 * base class out). They carry no rules of YoLeo's:
 * what a value means and what must be checked is the domain classes' to say.
 *
 * Most operations show that YoLeo is signed out with an `UNAUTHENTICATED`
 * error, which `OperationResponse` sees by itself. A read may answer as if
 * nothing were there instead (`User` answers `{ user: null }`), so such an
 * operation says how to tell with `signedOutWhen`.
 *
 * @example
 * export class DocumentOperation extends BaseOperation {
 *   static {
 *     this.query('Document')
 *     this.endpoint('document', { id: 'String!' })
 *     this.returns(DocumentNode, { nullable: true })
 *   }
 * }
 * const node = await graphqlClient.run(DocumentOperation, { id })
 */
export class BaseOperation {
  static {
    extend(this, OperationDefinitionDsl)
  }

  /** @type {string} its name, as in its text and in the logs (`'CreateFolder'`) */
  static get operationName () {
    return this.definition.name
  }

  /** @type {string} its text, generated from its endpoint, arguments and what it returns */
  static get text () {
    const { type, name, endpoint, arguments: endpointArguments, returns, union } = this.definition
    return queryText({ type, name, endpoint, arguments: endpointArguments, returns, union })
  }

  /**
   * The body of the request that sends this operation once per input: a JSON
   * array, which the API answers in the same order. The web app sends one
   * input, the operation alone in the array.
   *
   * @param {...object} inputs the operation's inputs
   * @returns {string}
   */
  static bodyFor (...inputs) {
    return JSON.stringify(inputs.map((input) => (
      { operationName: this.operationName, variables: this.definition.variables(input), query: this.text }
    )))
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
