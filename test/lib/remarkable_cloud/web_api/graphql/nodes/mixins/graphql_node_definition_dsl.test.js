import { GraphqlNodeDefinitionDsl } from '../../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/mixins/graphql_node_definition_dsl.js'
import { NodeDefinition } from '../../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/node_definition.js'

// A class with the mixin attached, as BaseNode attaches it.
class DeclaringNode {
  static {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(GraphqlNodeDefinitionDsl))
  }
}

class ShelfNode extends DeclaringNode {
  static {
    this.typename('Shelf')
    this.field('id', String)
    this.field('note', String, { nullable: true })
  }
}

class BookshelfNode extends ShelfNode {
  static {
    this.field('books', Number)
  }
}

const fieldNames = (Node) => Node.definition.fields.map(({ name }) => name)

describe('GraphqlNodeDefinitionDsl', () => {
  describe('.definition', () => {
    test('is the class\'s own definition, the same on every read', () => {
      expect(ShelfNode.definition).toBeInstanceOf(NodeDefinition)
      expect(ShelfNode.definition).toBe(ShelfNode.definition)
    })

    test('starts empty for the first class with the mixin', () => {
      expect(DeclaringNode.definition.fields).toEqual([])
    })

    test('starts a subclass from its parent\'s, which it adds to without changing', () => {
      expect(BookshelfNode.definition.typename).toBe('Shelf')
      expect(fieldNames(BookshelfNode)).toEqual(['id', 'note', 'books'])
      expect(fieldNames(ShelfNode)).toEqual(['id', 'note'])
    })
  })

  describe('.typename', () => {
    test('declares the API\'s name for the node', () => {
      expect(ShelfNode.definition.typename).toBe('Shelf')
    })
  })

  describe('.field', () => {
    test('declares a field, nullable when told', () => {
      expect(ShelfNode.definition.fields.map(({ name, nullable }) => ({ name, nullable }))).toEqual([
        { name: 'id', nullable: false },
        { name: 'note', nullable: true }
      ])
    })
  })
})
