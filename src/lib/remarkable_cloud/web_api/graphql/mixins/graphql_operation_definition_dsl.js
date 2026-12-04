import { OperationDefinition } from '../operation_definition.js'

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
   * What the endpoint answers: a node, read into it, or `String` for an
   * endpoint that answers a plain value (`completeUpload` answers the new
   * document's id), asked for with no selection and read like a node's
   * `String` field, so never empty. Null is a `ProtocolError`, unless
   * `nullable`.
   *
   * Like a node's field, it may also be `[Node]`, a list (`updateFiles`
   * answers the files it changed), or `Number`, a whole number
   * (`deleteFilesRecursively` answers how many items it deleted).
   *
   * `union`: the endpoint answers a union of kinds (`updateFiles` answers
   * documents and folders), of which the node is one. Its fields are asked
   * for in an inline fragment on its typename (`… on Document { id name }`),
   * and an item of another kind is a `ProtocolError`, as for any node whose
   * kind is checked. The node must declare its typename.
   *
   * @param {import('../nodes/node_definition.js').FieldType} type
   * @param {{ nullable?: boolean, union?: boolean }} [options]
   */
  returns (type, options) {
    this.definition.declareReturns(type, options)
  },

  /**
   * When its data means YoLeo is signed out, for an operation that answers
   * as if nothing were there instead of with an `UNAUTHENTICATED` error.
   *
   * @param {(data: object) => boolean} signedOutWhen
   */
  signedOutWhen (signedOutWhen) {
    this.definition.declareSignedOutWhen(signedOutWhen)
  }
}
