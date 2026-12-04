import { FoldersOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/folders_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('FoldersOperation', () => {
  describe('.PAGE_SIZE', () => {
    test('is the limit the web app was recorded with', () => {
      expect(FoldersOperation.PAGE_SIZE).toBe(RECORDED_OPERATIONS.Folders.variables.limit)
    })
  })

  describe('.bodyFor', () => {
    test('sends its input as the recorded variables', () => {
      const [{ variables }] = JSON.parse(FoldersOperation.bodyFor(RECORDED_OPERATIONS.Folders.variables))

      expect(variables).toEqual(RECORDED_OPERATIONS.Folders.variables)
    })
  })
})
