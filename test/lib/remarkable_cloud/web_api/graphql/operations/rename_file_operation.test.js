import { RenameFileOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/rename_file_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.RenameFile

describe('RenameFileOperation', () => {
  describe('.bodyFor', () => {
    test('sends the ids and the new name as the recorded variables', () => {
      const [{ variables }] = JSON.parse(RenameFileOperation.bodyFor({ ids: RECORDED.variables.ids, name: RECORDED.variables.input.name }))

      expect(variables).toEqual(RECORDED.variables)
    })
  })

  describe('.text', () => {
    test('asks for a document\'s fields in an inline fragment, as the web app does', () => {
      expect(RenameFileOperation.text).toContain('updateFiles(ids: $ids, input: $input) { __typename ... on Document { id name } }')
    })
  })
})
