import { CreateFolderOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/create_folder_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('CreateFolderOperation', () => {
  describe('.bodyFor', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(CreateFolderOperation.bodyFor(RECORDED_OPERATIONS.CreateFolder.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.CreateFolder.variables)
    })
  })
})
