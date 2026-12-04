import { GenerateUploadUrlOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/generate_upload_url_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('GenerateUploadUrlOperation', () => {
  describe('.bodyFor', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(GenerateUploadUrlOperation.bodyFor(RECORDED_OPERATIONS.GenerateUploadUrl.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.GenerateUploadUrl.variables)
    })
  })
})
