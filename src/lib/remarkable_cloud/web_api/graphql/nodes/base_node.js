import { ProtocolError } from '../../errors.js'

/**
 * @typedef {object} NodeField one field of a node, as its class declares it
 * @property {typeof BaseNode | null} Node the node it selects, for a nested selection or a list; null for a scalar
 * @property {(value: unknown, where: string) => unknown} read its value in an answer, read; throws a
 *   ProtocolError naming `where` (`'Folder.name'`) when the value is not of its kind
 */

/**
 * Declares one field: `nullable` lets it be null; `isValid` says whether a
 * value that is not null is of its kind, and `parse` reads it.
 *
 * @returns {NodeField}
 */
function field ({ kind, nullable = false, Node = null, isValid = () => true, parse = (value) => value }) {
  return Object.freeze({
    Node,
    read (value, where) {
      if (value === null && nullable) return null
      if (value === undefined || value === null || !isValid(value)) {
        throw new ProtocolError(`graphql: unexpected answer (${where} is not ${kind})`)
      }
      return parse(value)
    }
  })
}

/**
 * An object of the web app's GraphQL API, as YoLeo asks for it: a subclass
 * declares its `typename` and its `fields`, and the query text is generated
 * from them (`query_builder.js`), so YoLeo asks only for the fields it reads.
 * `fromGraphql` reads an answer into a frozen instance, and fails with a
 * ProtocolError (SH-8) when the answer is not that object.
 *
 * @example
 * export class FolderNode extends BaseNode {
 *   static typename = 'Folder'
 *   static fields = { id: BaseNode.string(), name: BaseNode.string(), parentId: BaseNode.string({ nullable: true }) }
 * }
 * FolderNode.fromGraphql(data.createFolder).id
 */
export class BaseNode {
  /**
   * Its `__typename`, as the API names it (`'Folder'`), checked in every
   * answer; written out so it survives minification. Undefined for an object
   * whose kind is not checked.
   *
   * @type {string | undefined}
   */
  static typename

  /** @type {Record<string, NodeField>} its fields, by the API's names */
  static fields = {}

  /**
   * @param {object} values its fields' values, read from an answer
   */
  constructor (values) {
    Object.assign(this, values)
  }

  /**
   * A string field, never empty.
   *
   * @param {{ nullable?: boolean }} [options] `nullable`: it may be null
   * @returns {NodeField}
   */
  static string ({ nullable = false } = {}) {
    return field({ kind: 'a non-empty string', nullable, isValid: (value) => typeof value === 'string' && value !== '' })
  }

  /**
   * A number field, never null.
   *
   * @returns {NodeField}
   */
  static number () {
    return field({ kind: 'a number', isValid: (value) => typeof value === 'number' })
  }

  /**
   * A boolean field, never null.
   *
   * @returns {NodeField}
   */
  static boolean () {
    return field({ kind: 'a boolean', isValid: (value) => typeof value === 'boolean' })
  }

  /**
   * A field holding another node, never null: a nested selection.
   *
   * @param {typeof BaseNode} Node
   * @returns {NodeField}
   */
  static node (Node) {
    return field({ kind: 'an object', Node, parse: (value) => Node.fromGraphql(value) })
  }

  /**
   * A field holding a list of nodes.
   *
   * @param {typeof BaseNode} Node the kind of every item
   * @returns {NodeField}
   */
  static list (Node) {
    return field({ kind: 'a list', Node, isValid: Array.isArray, parse: (items) => items.map((item) => Node.fromGraphql(item)) })
  }

  /**
   * The node an answer holds, frozen.
   *
   * @param {unknown} json one object of a GraphQL answer
   * @returns {BaseNode} an instance of the class it is called on
   * @throws {ProtocolError} when it is not an object, has another `__typename`,
   *   or a field is missing or of another kind
   */
  static fromGraphql (json) {
    const label = this.typename ?? 'list'
    if (json === null || typeof json !== 'object') throw new ProtocolError(`graphql: unexpected answer (${label} is not an object)`)
    if (this.typename && json.__typename !== this.typename) throw new ProtocolError(`graphql: unexpected answer (not a ${label})`)

    const values = Object.fromEntries(
      Object.entries(this.fields).map(([name, nodeField]) => [name, nodeField.read(json[name], `${label}.${name}`)])
    )
    return Object.freeze(new this(values))
  }
}
