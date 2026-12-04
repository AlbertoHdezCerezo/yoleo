import { CompleteUploadOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/complete_upload_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('CompleteUploadOperation', () => {
  describe('.text', () => {
    test('asks for the plain id, with no selection, as the web app does', () => {
      expect(CompleteUploadOperation.text).toBe('mutation CompleteUpload($input: CompleteUploadInput!) { completeUpload(input: $input) }')
    })
  })

  describe('.bodyFor', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(CompleteUploadOperation.bodyFor(RECORDED_OPERATIONS.CompleteUpload.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.CompleteUpload.variables)
    })
  })
})
