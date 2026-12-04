import { OperationDefinition } from '../operation_definition.js'
import { ExistingFolderValidator } from '../validators/existing_folder_validator.js'
import { PresenceValidator } from '../validators/presence_validator.js'
import { ResultMatchesValidator } from '../validators/result_matches_validator.js'

/** @type {WeakMap<Function, OperationDefinition>} */
const definitions = new WeakMap()

/**
 * The DSL, as a mixin of static members for an operation class: the
 * declarations an operation makes in its `static {}` block, each written into
 * the class's definition (`this.definition`). A class's definition starts as
 * a copy of its parent's.
 *
 * Attach it to a class with `Object.defineProperties(Class,
 * Object.getOwnPropertyDescriptors(GraphqlOperationDefinitionDsl))`, which
 * keeps its getter as a getter.
 *
 * @example
 * class CreateFolderOperation extends GraphqlOperation {
 *   static {
 *     this.mutation('CreateFolder')
 *     this.endpoint('createFolder', { input: 'CreateFolderInput!' })
 *     this.variables(({ name, parentId }) => ({ input: { name, parentId } }))
 *     this.returns(FolderNode)
 *     this.validatesPresenceOf('name')
 *     this.validatesResultMatches('name', 'parentId')
 *   }
 * }
 */
export const GraphqlOperationDefinitionDsl = {
  /** @returns {OperationDefinition} what this class declares, its parent's declarations included */
  get definition () {
    if (!definitions.has(this)) {
      // the first class with the mixin starts empty; its subclasses from their parent's
      const inherited = Object.getPrototypeOf(this).definition
      definitions.set(this, inherited ? inherited.copy() : new OperationDefinition())
    }
    return definitions.get(this)
  },

  /**
   * A query: an operation that reads.
   *
   * @param {string} name its name (`'Folders'`)
   */
  query (name) {
    this.definition.declareOperation('query', name)
  },

  /**
   * A mutation: an operation whose endpoint belongs to GraphQL's `Mutation` type.
   *
   * @param {string} name its name (`'CreateFolder'`)
   */
  mutation (name) {
    this.definition.declareOperation('mutation', name)
  },

  /**
   * The endpoint it calls: the server's function, like `document` or
   * `createFolder` (in GraphQL terms, its root field; every call goes to the
   * same address), and the endpoint's arguments with their GraphQL types;
   * each argument is passed a variable of the same name. The answer comes
   * back under the endpoint's name.
   *
   * @param {string} endpoint (`'folders'`)
   * @param {Record<string, string>} [endpointArguments] (`{ limit: 'Int!', offset: 'Int!' }`)
   */
  endpoint (endpoint, endpointArguments) {
    this.definition.declareEndpoint(endpoint, endpointArguments)
  },

  /**
   * How its input becomes its variables, when they are shaped differently;
   * otherwise the input is sent as is.
   *
   * @param {(input: object) => object} variables
   */
  variables (variables) {
    this.definition.declareVariables(variables)
  },

  /**
   * The node the endpoint answers. Null is a `ProtocolError`, unless `nullable`.
   *
   * @param {typeof import('../nodes/base_node.js').BaseNode} Node
   * @param {{ nullable?: boolean }} [options]
   */
  returns (Node, options) {
    this.definition.declareReturns(Node, options)
  },

  /**
   * When its data means YoLeo is signed out, for an operation that answers
   * as if nothing were there instead of with an `UNAUTHENTICATED` error.
   *
   * @param {(data: object) => boolean} signedOutWhen
   */
  signedOutWhen (signedOutWhen) {
    this.definition.declareSignedOutWhen(signedOutWhen)
  },

  /**
   * That an input value is not empty, before the operation starts; nothing
   * is sent otherwise (PresenceValidator).
   *
   * @param {string} key
   */
  validatesPresenceOf (key) {
    this.definition.declareValidator(new PresenceValidator(key))
  },

  /**
   * That an input value is the top level or a folder outside the trash,
   * before the operation starts; nothing is sent otherwise. It sends
   * `Folders` first, one request per 100 folders (ExistingFolderValidator).
   *
   * @param {string} key
   */
  validatesExistingFolder (key) {
    this.definition.declareValidator(new ExistingFolderValidator(key))
  },

  /**
   * That the result holds these input values as they were sent, after the
   * operation ends (ResultMatchesValidator).
   *
   * @param {...string} keys
   */
  validatesResultMatches (...keys) {
    this.definition.declareValidator(new ResultMatchesValidator(...keys))
  }
}
