import { ProtocolError } from '../../errors.js'

/** @typedef {typeof import('./base_node.js').BaseNode} NodeClass */

/**
 * The type of a field, as declared: `String`, `Number` or `Boolean` for a scalar, a node class for a nested node, or `[NodeClass]` for a list of nodes.
 *
 * @typedef {StringConstructor | NumberConstructor | BooleanConstructor | NodeClass | [NodeClass]} FieldType
 */

// What each scalar type accepts: a string is never empty, as the API never answers one YoLeo could use;
// a number is whole and exact, as a generation (16 digits) must compare exactly.
const SCALARS = new Map([
  [String, { kind: 'a non-empty string', isValid: (value) => typeof value === 'string' && value !== '' }],
  [Number, { kind: 'a whole number', isValid: Number.isSafeInteger }],
  [Boolean, { kind: 'a boolean', isValid: (value) => typeof value === 'boolean' }]
])

/**
 * How a field of `type` is read: what it must be, and how it becomes a value.
 *
 * @param {FieldType} type
 * @returns {{ kind: string, isValid: (value: unknown) => boolean, parse: (value: unknown) => unknown, nodeClass: NodeClass | null }}
 */
function readerFor (type) {
  if (SCALARS.has(type)) return { ...SCALARS.get(type), parse: (value) => value, nodeClass: null }

  if (Array.isArray(type)) {
    const [Item] = type
    return { kind: 'a list', isValid: Array.isArray, parse: (items) => items.map((item) => Item.fromGraphql(item)), nodeClass: Item }
  }

  return { kind: 'an object', isValid: () => true, parse: (value) => type.fromGraphql(value), nodeClass: type }
}

/**
 * One field of a node, or the endpoint's answer, which is the root field of
 * an operation: its name, the node it selects, and how its value is read from
 * an answer.
 *
 * @example
 * new NodeField('completeUpload', String).read('aab7…', 'CompleteUpload.completeUpload')   // 'aab7…'
 */
export class NodeField {
  /** @type {ReturnType<typeof readerFor>} */
  #reader

  /**
   * @param {string} name the API's name for it (`'parentId'`)
   * @param {FieldType} type
   * @param {{ nullable?: boolean }} [options] `nullable`: it may be null
   */
  constructor (name, type, { nullable = false } = {}) {
    /** @type {string} */
    this.name = name
    /** @type {boolean} */
    this.nullable = nullable
    this.#reader = readerFor(type)
  }

  /** @type {NodeClass | null} the node it selects (a list's item, or a nested node); null for a scalar */
  get nodeClass () {
    return this.#reader.nodeClass
  }

  /**
   * Its value in an answer, read.
   *
   * @param {unknown} value
   * @param {string} where what to name in the error (`'Folder.name'`)
   * @returns {unknown}
   * @throws {ProtocolError} when the value is missing, or not of its type
   */
  read (value, where) {
    if (value === null && this.nullable) return null

    const { kind, isValid, parse } = this.#reader
    if (value === undefined || value === null || !isValid(value)) {
      throw new ProtocolError(`graphql: unexpected answer (${where} is not ${kind})`)
    }
    return parse(value)
  }
}

/**
 * Everything a node declares in its static block: the API's `__typename` for
 * it, and its fields. The DSL (GraphqlNodeDefinitionDsl) writes it; the query
 * builder writes the node's selection from it, and `valuesFrom` reads an
 * answer with it.
 *
 * @example
 * const definition = new NodeDefinition(FolderNode)
 * definition.declareTypename('Folder')
 * definition.declareField('id', String)
 * definition.valuesFrom({ __typename: 'Folder', id: 'b7d2…' })   // { id: 'b7d2…' }
 */
export class NodeDefinition {
  /** @type {Function} */
  #owner
  /** @type {string | undefined} */
  #typename
  /** @type {NodeField[]} */
  #fields = []

  /**
   * @param {Function} owner the node class the definition belongs to
   */
  constructor (owner) {
    this.#owner = owner
  }

  /**
   * @param {Function} owner the subclass the copy belongs to
   * @returns {NodeDefinition} a copy to add to without changing this one
   */
  copy (owner) {
    const copy = new NodeDefinition(owner)
    copy.#typename = this.#typename
    copy.#fields = [...this.#fields]
    return copy
  }

  /** @type {Function} the node class the definition belongs to */
  get owner () {
    return this.#owner
  }

  /** @type {string | undefined} the `__typename` every answer must have; undefined when its kind is not checked */
  get typename () {
    return this.#typename
  }

  /** @type {NodeField[]} its fields, in the order declared */
  get fields () {
    return [...this.#fields]
  }

  /**
   * The API's name for the node, checked against `__typename`; written out so
   * it survives minification.
   *
   * @param {string} typename
   */
  declareTypename (typename) {
    this.#typename = typename
  }

  /**
   * @param {string} name the API's name for it
   * @param {FieldType} type
   * @param {{ nullable?: boolean }} [options]
   */
  declareField (name, type, options) {
    this.#fields.push(new NodeField(name, type, options))
  }

  /**
   * The values of its fields in an answer, read; anything else in the answer
   * is left out.
   *
   * @param {unknown} json one object of a GraphQL answer
   * @returns {Record<string, unknown>}
   * @throws {ProtocolError} when it is not an object, has another `__typename`,
   *   or a field is missing or of another type
   */
  valuesFrom (json) {
    const label = this.#typename ?? 'list'
    if (json === null || typeof json !== 'object') throw new ProtocolError(`graphql: unexpected answer (${label} is not an object)`)
    if (this.#typename && json.__typename !== this.#typename) throw new ProtocolError(`graphql: unexpected answer (not a ${label})`)

    return Object.fromEntries(this.#fields.map((field) => [field.name, field.read(json[field.name], `${label}.${field.name}`)]))
  }
}
