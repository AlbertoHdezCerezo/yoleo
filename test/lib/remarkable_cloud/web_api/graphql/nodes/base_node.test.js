import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { BaseNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/base_node.js'

class TagNode extends BaseNode {
  static {
    this.typename('Tag')
    this.field('label', String)
  }
}

describe('BaseNode', () => {
  describe('constructor', () => {
    test('keeps the values it is given', () => {
      expect(new TagNode({ label: 'novels' }).label).toBe('novels')
    })
  })

  describe('.definition', () => {
    test('is what the node declares in its static block', () => {
      expect(TagNode.definition.typename).toBe('Tag')
      expect(TagNode.definition.fields.map(({ name }) => name)).toEqual(['label'])
    })
  })

  describe('.fromGraphql', () => {
    test('is a frozen instance of the node it is called on, with its fields only', () => {
      const tag = TagNode.fromGraphql({ __typename: 'Tag', label: 'novels', hash: 'not asked for' })

      expect(tag).toBeInstanceOf(TagNode)
      expect(Object.isFrozen(tag)).toBe(true)
      expect({ ...tag }).toEqual({ label: 'novels' })
    })

    test('fails with a ProtocolError when the answer is not the node', () => {
      expect(() => TagNode.fromGraphql({ __typename: 'Folder', label: 'novels' })).toThrow(WebApi.ProtocolError)
    })
  })
})
