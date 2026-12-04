import { DeleteFilesRecursivelyOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/delete_files_recursively_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.DeleteFilesRecursively

describe('DeleteFilesRecursivelyOperation', () => {
  describe('.bodyFor', () => {
    test('sends the ids as the recorded variables', () => {
      const [{ variables }] = JSON.parse(DeleteFilesRecursivelyOperation.bodyFor(RECORDED.variables))

      expect(variables).toEqual(RECORDED.variables)
    })
  })

  describe('.text', () => {
    test('is the recorded text, on one line', () => {
      expect(DeleteFilesRecursivelyOperation.text).toBe(RECORDED.query.replace(/\s+/g, ' '))
    })
  })
})
