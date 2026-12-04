import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { DocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { PageInfoNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/page_info_node.js'
import { PaginatedListNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/paginated_list_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.Folders.response.data.folders

// A page of folders whose pageInfo has these values.
const aPage = (pageInfo) => PaginatedListNode.of(FolderNode).fromGraphql({ ...RECORDED, pageInfo: { ...RECORDED.pageInfo, ...pageInfo } })

describe('PaginatedListNode', () => {
  describe('.of', () => {
    test('is a PaginatedListNode reading the recorded Folders answer into folders and its page info', () => {
      const list = PaginatedListNode.of(FolderNode).fromGraphql(RECORDED)

      expect(list).toBeInstanceOf(PaginatedListNode)
      expect(list.nodes.map(({ id }) => id)).toEqual(RECORDED.nodes.map(({ id }) => id))
      list.nodes.forEach((node) => expect(node).toBeInstanceOf(FolderNode))
      expect(list.pageInfo).toBeInstanceOf(PageInfoNode)
    })

    test('is the same class for the same item, and another for another item', () => {
      expect(PaginatedListNode.of(FolderNode)).toBe(PaginatedListNode.of(FolderNode))
      expect(PaginatedListNode.of(DocumentNode)).not.toBe(PaginatedListNode.of(FolderNode))
    })

    test('fails with a ProtocolError when an item is not of its kind', () => {
      const json = { ...RECORDED, nodes: [RECORDED_OPERATIONS.Document.response.data.document] }

      expect(() => PaginatedListNode.of(FolderNode).fromGraphql(json)).toThrow(WebApi.ProtocolError)
    })

    test('fails with a ProtocolError when there is no page info', () => {
      expect(() => PaginatedListNode.of(FolderNode).fromGraphql({ ...RECORDED, pageInfo: null })).toThrow(WebApi.ProtocolError)
    })
  })

  describe('#hasNext', () => {
    test('is whether more pages come after this one', () => {
      expect(aPage({ hasNext: true }).hasNext).toBe(true)
      expect(aPage({ hasNext: false }).hasNext).toBe(false)
    })
  })

  describe('#next', () => {
    test('is the variables of the page after this one', () => {
      expect(aPage({ offset: 100 }).next(100)).toEqual({ limit: 100, offset: 200 })
    })
  })
})
