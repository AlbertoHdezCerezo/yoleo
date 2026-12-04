import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { BaseNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/base_node.js'

class TagNode extends BaseNode {
  static typename = 'Tag'
  static fields = { label: BaseNode.string() }
}

class ShelfNode extends BaseNode {
  static typename = 'Shelf'
  static fields = {
    id: BaseNode.string(),
    note: BaseNode.string({ nullable: true }),
    size: BaseNode.number(),
    pinned: BaseNode.boolean(),
    tag: BaseNode.node(TagNode),
    tags: BaseNode.list(TagNode)
  }
}

// A node whose kind is not checked, as a page of a list.
class PageNode extends BaseNode {
  static fields = { size: BaseNode.number() }
}

const TAG = { __typename: 'Tag', label: 'novels' }
const SHELF = { __typename: 'Shelf', id: 'shelf-1', note: null, size: 3, pinned: false, tag: TAG, tags: [TAG, TAG] }

// The shelf answer with `field` set to `value`.
const shelfWith = (field, value) => ({ ...SHELF, [field]: value })

describe('BaseNode', () => {
  describe('constructor', () => {
    test('keeps the values it is given', () => {
      expect(new TagNode({ label: 'novels' }).label).toBe('novels')
    })
  })

  describe('.string', () => {
    test('reads a string', () => {
      expect(ShelfNode.fromGraphql(SHELF).id).toBe('shelf-1')
    })

    test.each([
      ['empty', ''],
      ['null', null],
      ['missing', undefined],
      ['a number', 1]
    ])('fails with a ProtocolError when it is %s', (_, value) => {
      expect(() => ShelfNode.fromGraphql(shelfWith('id', value))).toThrow(WebApi.ProtocolError)
    })

    test('reads null when nullable', () => {
      expect(ShelfNode.fromGraphql(shelfWith('note', null)).note).toBeNull()
    })

    test('still fails with a ProtocolError when nullable and missing or empty', () => {
      expect(() => ShelfNode.fromGraphql(shelfWith('note', undefined))).toThrow(WebApi.ProtocolError)
      expect(() => ShelfNode.fromGraphql(shelfWith('note', ''))).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.number', () => {
    test('reads a number, zero included', () => {
      expect(ShelfNode.fromGraphql(shelfWith('size', 0)).size).toBe(0)
    })

    test('fails with a ProtocolError on another kind', () => {
      expect(() => ShelfNode.fromGraphql(shelfWith('size', '3'))).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.boolean', () => {
    test('reads a boolean', () => {
      expect(ShelfNode.fromGraphql(shelfWith('pinned', true)).pinned).toBe(true)
    })

    test('fails with a ProtocolError on another kind', () => {
      expect(() => ShelfNode.fromGraphql(shelfWith('pinned', 'false'))).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.node', () => {
    test('reads the nested node', () => {
      const { tag } = ShelfNode.fromGraphql(SHELF)

      expect(tag).toBeInstanceOf(TagNode)
      expect(tag.label).toBe('novels')
    })

    test.each([
      ['null', null],
      ['not the node', { ...TAG, __typename: 'Shelf' }]
    ])('fails with a ProtocolError when it is %s', (_, value) => {
      expect(() => ShelfNode.fromGraphql(shelfWith('tag', value))).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.list', () => {
    test('reads every item as a node', () => {
      const { tags } = ShelfNode.fromGraphql(SHELF)

      expect(tags).toHaveLength(2)
      tags.forEach((tag) => expect(tag).toBeInstanceOf(TagNode))
    })

    test.each([
      ['not a list', TAG],
      ['a list with an item that is not the node', [TAG, { label: 'no typename' }]]
    ])('fails with a ProtocolError when it is %s', (_, value) => {
      expect(() => ShelfNode.fromGraphql(shelfWith('tags', value))).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.fromGraphql', () => {
    test('is a frozen instance of the node it is called on, with its fields only', () => {
      const shelf = ShelfNode.fromGraphql({ ...SHELF, hash: 'not asked for' })

      expect(shelf).toBeInstanceOf(ShelfNode)
      expect(Object.isFrozen(shelf)).toBe(true)
      expect(Object.keys(shelf)).toEqual(['id', 'note', 'size', 'pinned', 'tag', 'tags'])
    })

    test.each([
      ['another __typename', { ...TAG, __typename: 'Folder' }],
      ['no __typename', { label: 'novels' }],
      ['null', null],
      ['not an object', 'Tag']
    ])('fails with a ProtocolError on %s', (_, json) => {
      expect(() => TagNode.fromGraphql(json)).toThrow(WebApi.ProtocolError)
    })

    test('does not check the kind of a node without a typename', () => {
      expect(PageNode.fromGraphql({ __typename: 'PaginatedFolders', size: 1 }).size).toBe(1)
    })
  })
})
