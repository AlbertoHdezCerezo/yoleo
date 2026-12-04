import { MoveFilesOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/move_files_operation.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.MoveFiles

describe('MoveFilesOperation', () => {
  describe('.bodyFor', () => {
    test('sends the ids, and the new parent as the input\'s parent, where the web app puts it', () => {
      const [{ variables }] = JSON.parse(MoveFilesOperation.bodyFor(RECORDED.variables))

      expect(variables).toEqual({ ids: RECORDED.variables.ids, input: { parent: RECORDED.variables.newParentId } })
    })
  })

  describe('.text', () => {
    test('asks for a document\'s fields in an inline fragment, as the web app does', () => {
      expect(MoveFilesOperation.text).toContain('updateFiles(ids: $ids, input: $input) { __typename ... on Document { id parentId } }')
    })
  })
})
