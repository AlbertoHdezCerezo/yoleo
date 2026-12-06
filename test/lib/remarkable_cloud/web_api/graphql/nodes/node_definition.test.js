import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { BaseNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/base_node.js'
import { NodeDefinition, NodeField } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/node_definition.js'

class TagNode extends BaseNode {
  static {
    this.typename('Tag')
    this.field('label', String)
  }
}

// A shelf: one field of each type.
function aShelfDefinition () {
  const definition = new NodeDefinition()
  definition.declareTypename('Shelf')
  definition.declareField('id', String)
  definition.declareField('note', String, { nullable: true })
  definition.declareField('pinned', Boolean)
  definition.declareField('count', Number)
  definition.declareField('tag', TagNode)
  definition.declareField('tags', [TagNode])
  return definition
}

const TAG = { __typename: 'Tag', label: 'novels' }
const SHELF = { __typename: 'Shelf', id: 'shelf-1', note: null, pinned: false, count: 1796373422233542, tag: TAG, tags: [TAG, TAG] }

// The values read from the shelf answer with `field` set to `value`.
const shelfWith = (field, value) => () => aShelfDefinition().valuesFrom({ ...SHELF, [field]: value })

describe('NodeDefinition', () => {
  describe('#typename', () => {
    test('is undefined until declared', () => {
      expect(new NodeDefinition().typename).toBeUndefined()
    })

    test('is the declared typename', () => {
      expect(aShelfDefinition().typename).toBe('Shelf')
    })
  })

  describe('#fields', () => {
    test('are the declared fields, in order, with what they select', () => {
      expect(aShelfDefinition().fields.map(({ name, nullable, nodeClass }) => ({ name, nullable, nodeClass }))).toEqual([
        { name: 'id', nullable: false, nodeClass: null },
        { name: 'note', nullable: true, nodeClass: null },
        { name: 'pinned', nullable: false, nodeClass: null },
        { name: 'count', nullable: false, nodeClass: null },
        { name: 'tag', nullable: false, nodeClass: TagNode },
        { name: 'tags', nullable: false, nodeClass: TagNode }
      ])
    })
  })

  describe('#copy', () => {
    test('has the same typename and fields, and is added to without changing the original', () => {
      const definition = aShelfDefinition()
      const copy = definition.copy()
      copy.declareField('extra', String)

      expect(copy.typename).toBe('Shelf')
      expect(copy.fields.map(({ name }) => name)).toContain('extra')
      expect(definition.fields.map(({ name }) => name)).not.toContain('extra')
    })

    test('belongs to the subclass it is copied for', () => {
      class ShelfNode extends BaseNode {}

      expect(aShelfDefinition().copy(ShelfNode).owner).toBe(ShelfNode)
    })
  })

  describe('#valuesFrom', () => {
    test('reads every declared field, and leaves out the rest', () => {
      const values = aShelfDefinition().valuesFrom({ ...SHELF, hash: 'not asked for' })

      expect(Object.keys(values)).toEqual(['id', 'note', 'pinned', 'count', 'tag', 'tags'])
      expect(values).toMatchObject({ id: 'shelf-1', note: null, pinned: false, count: 1796373422233542 })
    })

    test('reads a nested node and a list of nodes as nodes', () => {
      const { tag, tags } = aShelfDefinition().valuesFrom(SHELF)

      expect(tag).toBeInstanceOf(TagNode)
      expect(tags).toHaveLength(2)
      tags.forEach((item) => expect(item).toBeInstanceOf(TagNode))
    })

    test.each([
      ['a String that is empty', 'id', ''],
      ['a String that is a number', 'id', 1],
      ['a nullable String that is empty', 'note', ''],
      ['a Boolean that is a string', 'pinned', 'false'],
      ['a Number that is a string', 'count', '1796373422233542'],
      ['a Number that is a fraction', 'count', 1.5],
      ['a Number too large to be exact', 'count', Number.MAX_SAFE_INTEGER + 1],
      ['a node that is null', 'tag', null],
      ['a node of another kind', 'tag', { ...TAG, __typename: 'Shelf' }],
      ['a list that is not a list', 'tags', TAG],
      ['a list with an item of another kind', 'tags', [TAG, { label: 'no typename' }]]
    ])('fails with a ProtocolError on %s', (_, field, value) => {
      expect(shelfWith(field, value)).toThrow(WebApi.ProtocolError)
    })

    test.each(['id', 'note'])('fails with a ProtocolError when %s is missing, nullable or not', (field) => {
      expect(shelfWith(field, undefined)).toThrow(WebApi.ProtocolError)
    })

    test('reads null for a nullable field only', () => {
      expect(shelfWith('note', null)().note).toBeNull()
      expect(shelfWith('id', null)).toThrow(WebApi.ProtocolError)
    })

    test.each([
      ['another __typename', { ...SHELF, __typename: 'Folder' }],
      ['no __typename', { ...SHELF, __typename: undefined }],
      ['null', null],
      ['not an object', 'Shelf']
    ])('fails with a ProtocolError on %s', (_, json) => {
      expect(() => aShelfDefinition().valuesFrom(json)).toThrow(WebApi.ProtocolError)
    })

    test('does not check the kind when there is no typename', () => {
      const definition = new NodeDefinition()
      definition.declareField('pinned', Boolean)

      expect(definition.valuesFrom({ __typename: 'PaginatedFolders', pinned: true })).toEqual({ pinned: true })
    })
  })
})

describe('NodeField', () => {
  describe('constructor', () => {
    test('keeps its name and whether it may be null', () => {
      expect(new NodeField('note', String, { nullable: true })).toMatchObject({ name: 'note', nullable: true })
      expect(new NodeField('id', String).nullable).toBe(false)
    })
  })

  describe('#nodeClass', () => {
    test.each([
      ['a nested node', TagNode, TagNode],
      ['a list of nodes', [TagNode], TagNode],
      ['a plain value', String, null]
    ])('is what %s selects', (_, type, nodeClass) => {
      expect(new NodeField('field', type).nodeClass).toBe(nodeClass)
    })
  })

  describe('#read', () => {
    test('reads a plain value as is, and a node into its node', () => {
      expect(new NodeField('id', String).read('aab7d732', 'Upload.id')).toBe('aab7d732')
      expect(new NodeField('tag', TagNode).read(TAG, 'Shelf.tag')).toBeInstanceOf(TagNode)
    })

    test('reads null only when the field may be null', () => {
      expect(new NodeField('note', String, { nullable: true }).read(null, 'Shelf.note')).toBeNull()
      expect(() => new NodeField('id', String).read(null, 'Shelf.id')).toThrow(WebApi.ProtocolError)
    })

    test.each([
      ['missing', undefined],
      ['empty', ''],
      ['not a string', 7]
    ])('fails with a ProtocolError on a String that is %s', (_, value) => {
      expect(() => new NodeField('id', String).read(value, 'Shelf.id')).toThrow(WebApi.ProtocolError)
    })
  })
})
