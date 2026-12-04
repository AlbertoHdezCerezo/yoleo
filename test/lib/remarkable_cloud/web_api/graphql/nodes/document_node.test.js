import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { DocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.Document.response.data.document
const TRASHED = RECORDED_OPERATIONS.Document.answers.trashed.response.data.document

describe('DocumentNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded document', () => {
      expect(DocumentNode.fromGraphql(RECORDED)).toMatchObject({ id: RECORDED.id, name: RECORDED.name, parentId: RECORDED.parentId })
    })

    test('fails with a ProtocolError on a document without an id', () => {
      expect(() => DocumentNode.fromGraphql({ ...RECORDED, id: null })).toThrow(WebApi.ProtocolError)
    })
  })

  describe('#inTrash', () => {
    test('is true when its parent is the trash', () => {
      expect(DocumentNode.fromGraphql(TRASHED).inTrash).toBe(true)
    })

    test('is false in a folder', () => {
      expect(DocumentNode.fromGraphql(RECORDED).inTrash).toBe(false)
    })
  })

  describe('#folderId', () => {
    test.each([
      ['its parent, in a folder', RECORDED, RECORDED.parentId],
      ['null at the top level', { ...RECORDED, parentId: null }, null],
      ['null in the trash', TRASHED, null]
    ])('is %s', (_, json, folderId) => {
      expect(DocumentNode.fromGraphql(json).folderId).toBe(folderId)
    })
  })
})
