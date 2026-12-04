import { NodeDefinition } from '../nodes/node_definition.js'

/** @type {WeakMap<Function, NodeDefinition>} */
const definitions = new WeakMap()

/**
 * The DSL, as a mixin of static members for a node class: the declarations a
 * node makes in its `static {}` block, each written into the class's
 * definition (`this.definition`). A class's definition starts as a copy of
 * its parent's, so a subclass adds to it without changing the parent.
 *
 * Attach it to a class with `Object.defineProperties(Class,
 * Object.getOwnPropertyDescriptors(GraphqlNodeDefinitionDsl))`, which keeps
 * its getter as a getter.
 *
 * @example
 * class FolderNode extends BaseNode {
 *   static {
 *     this.typename('Folder')
 *     this.field('id', String)
 *     this.field('parentId', String, { nullable: true })
 *     this.field('children', [FolderNode])
 *   }
 * }
 */
export const GraphqlNodeDefinitionDsl = {
  /** @returns {NodeDefinition} what this class declares, its parent's declarations included */
  get definition () {
    if (!definitions.has(this)) {
      // the first class with the mixin starts empty; its subclasses from their parent's
      const inherited = Object.getPrototypeOf(this).definition
      definitions.set(this, inherited ? inherited.copy() : new NodeDefinition())
    }
    return definitions.get(this)
  },

  /**
   * The API's name for the node (`'Folder'`): every answer must have it as
   * its `__typename`. Without it, the kind is not checked.
   *
   * @param {string} typename
   */
  typename (typename) {
    this.definition.declareTypename(typename)
  },

  /**
   * A field YoLeo reads, and so asks for: `String` (never empty), `Number`
   * (a whole number, exact), `Boolean`, a node class for a nested node, or
   * `[NodeClass]` for a list.
   * Never null, unless `nullable`.
   *
   * @param {string} name the API's name for it (`'parentId'`)
   * @param {import('../nodes/node_definition.js').FieldType} type
   * @param {{ nullable?: boolean }} [options]
   */
  field (name, type, options) {
    this.definition.declareField(name, type, options)
  }
}
