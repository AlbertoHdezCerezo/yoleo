import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const [INNER, TRASHED, TOP_LEVEL] = RECORDED_OPERATIONS.Folders.response.data.folders.nodes

describe('FolderNode', () => {
  describe('.fromGraphql', () => {
    test('reads a recorded folder of Folders', () => {
      expect({ ...FolderNode.fromGraphql(INNER) }).toEqual({ id: INNER.id, name: INNER.name, parentId: INNER.parentId })
    })

    test('reads the recorded folder of CreateFolder', () => {
      const created = RECORDED_OPERATIONS.CreateFolder.response.data.createFolder

      expect(FolderNode.fromGraphql(created)).toMatchObject({ id: created.id, parentId: created.parentId })
    })

    test.each([
      ['null at the top level', TOP_LEVEL, null],
      ['"trash" in the trash', TRASHED, 'trash']
    ])('keeps the parent as the API sends it: %s', (_, json, parentId) => {
      expect(FolderNode.fromGraphql(json).parentId).toBe(parentId)
    })

    test('fails with a ProtocolError on a folder without a name', () => {
      expect(() => FolderNode.fromGraphql({ ...INNER, name: null })).toThrow(WebApi.ProtocolError)
    })

    test('fails with a ProtocolError on a document', () => {
      expect(() => FolderNode.fromGraphql(RECORDED_OPERATIONS.Document.response.data.document)).toThrow(WebApi.ProtocolError)
    })
  })
})
