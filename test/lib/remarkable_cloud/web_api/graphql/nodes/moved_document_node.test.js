import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { MovedDocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/moved_document_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const [RECORDED] = RECORDED_OPERATIONS.MoveFiles.response.data.updateFiles

describe('MovedDocumentNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded document: its id and new parent', () => {
      expect({ ...MovedDocumentNode.fromGraphql(RECORDED) }).toEqual({ id: RECORDED.id, parentId: RECORDED.parentId })
    })

    test('takes null as the parent, at the top level', () => {
      expect(MovedDocumentNode.fromGraphql({ ...RECORDED, parentId: null }).parentId).toBeNull()
    })

    test('fails with a ProtocolError on a folder', () => {
      expect(() => MovedDocumentNode.fromGraphql({ ...RECORDED, __typename: 'Folder' })).toThrow(WebApi.ProtocolError)
    })
  })
})
