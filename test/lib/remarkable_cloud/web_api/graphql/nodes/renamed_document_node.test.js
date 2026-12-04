import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { RenamedDocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/renamed_document_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const [RECORDED] = RECORDED_OPERATIONS.RenameFile.response.data.updateFiles

describe('RenamedDocumentNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded document: its id and new name', () => {
      expect({ ...RenamedDocumentNode.fromGraphql(RECORDED) }).toEqual({ id: RECORDED.id, name: RECORDED.name })
    })

    test('fails with a ProtocolError on a folder', () => {
      expect(() => RenamedDocumentNode.fromGraphql({ ...RECORDED, __typename: 'Folder' })).toThrow(WebApi.ProtocolError)
    })
  })
})
