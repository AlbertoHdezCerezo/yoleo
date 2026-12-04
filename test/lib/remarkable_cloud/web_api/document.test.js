import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { RECORDED_OPERATIONS } from '../../../support/remarkable_cloud/web_cloud_stub.js'

describe('Document', () => {
  describe('.name', () => {
    test('is WebApi.Document', () => {
      expect(WebApi.Document.name).toBe('WebApi.Document')
    })
  })

  describe('.fromGraphql', () => {
    test('is the document of a Document answer, in its folder', () => {
      const node = RECORDED_OPERATIONS.Document.response.data.document
      const document = WebApi.Document.fromGraphql(node)

      expect(document).toBeInstanceOf(WebApi.Document)
      expect(document).toMatchObject({ id: node.id, name: node.name, folderId: node.parentId, inTrash: false })
    })

    test('is in the trash, without a folder, when its parent is "trash"', () => {
      const node = RECORDED_OPERATIONS.Document.answers.trashed.response.data.document

      expect(WebApi.Document.fromGraphql(node)).toMatchObject({ id: node.id, folderId: null, inTrash: true })
    })

    test('is at the top level when its parent is null', () => {
      const node = { ...RECORDED_OPERATIONS.Document.response.data.document, parentId: null }

      expect(WebApi.Document.fromGraphql(node)).toMatchObject({ folderId: null, inTrash: false })
    })

    test('fails with a ProtocolError when the document has no id', () => {
      const node = { ...RECORDED_OPERATIONS.Document.response.data.document, id: null }

      expect(() => WebApi.Document.fromGraphql(node)).toThrow(WebApi.ProtocolError)
    })
  })
})
