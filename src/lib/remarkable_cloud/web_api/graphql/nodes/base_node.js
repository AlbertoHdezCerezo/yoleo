import { extend } from '../../../../declarations/index.js'
import { GraphqlNodeDefinitionDsl } from '../mixins/graphql_node_definition_dsl.js'

/**
 * An object of the web app's GraphQL API, as YoLeo asks for it: a subclass
 * declares its typename and its fields in its `static {}` block (with the
 * GraphqlNodeDefinitionDsl mixin), and the query text is generated from them
 * (`query_builder.js`), so YoLeo asks only for the fields it reads.
 * `fromGraphql` reads an answer into a frozen instance, and fails with a
 * ProtocolError (SH-8) when the answer is not that object.
 *
 * @example
 * export class FolderNode extends BaseNode {
 *   static {
 *     this.typename('Folder')
 *     this.field('id', String)
 *     this.field('name', String)
 *     this.field('parentId', String, { nullable: true })
 *   }
 * }
 * FolderNode.fromGraphql(data.createFolder).id
 */
export class BaseNode {
  static {
    extend(this, GraphqlNodeDefinitionDsl)
  }

  /**
   * @param {object} values its fields' values, read from an answer
   */
  constructor (values) {
    Object.assign(this, values)
  }

  /**
   * The node an answer holds, frozen.
   *
   * @param {unknown} json one object of a GraphQL answer
   * @returns {BaseNode} an instance of the class it is called on
   * @throws {import('../../errors.js').ProtocolError} when it is not an object,
   *   has another `__typename`, or a field is missing or of another type
   */
  static fromGraphql (json) {
    return Object.freeze(new this(this.definition.valuesFrom(json)))
  }
}
