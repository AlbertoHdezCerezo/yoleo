import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { UploadUrlNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/upload_url_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.GenerateUploadUrl.response.data.generateUploadUrl

describe('UploadUrlNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded address, path and token', () => {
      expect({ ...UploadUrlNode.fromGraphql(RECORDED) }).toEqual(RECORDED)
    })

    test.each(['uploadUrl', 'gcsPath', 'uploadToken'])('fails with a ProtocolError when %s is missing', (field) => {
      expect(() => UploadUrlNode.fromGraphql({ ...RECORDED, [field]: undefined })).toThrow(WebApi.ProtocolError)
    })
  })
})
