import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { DocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.Document.response.data.document
const TRASHED = RECORDED_OPERATIONS.Document.answers.trashed.response.data.document

describe('DocumentNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded document', () => {
      expect({ ...DocumentNode.fromGraphql(RECORDED) }).toEqual({ id: RECORDED.id, name: RECORDED.name, parentId: RECORDED.parentId })
    })

    test('keeps the parent as the API sends it, "trash" in the trash', () => {
      expect(DocumentNode.fromGraphql(TRASHED).parentId).toBe('trash')
    })

    test('fails with a ProtocolError on a document without an id', () => {
      expect(() => DocumentNode.fromGraphql({ ...RECORDED, id: null })).toThrow(WebApi.ProtocolError)
    })
  })
})
