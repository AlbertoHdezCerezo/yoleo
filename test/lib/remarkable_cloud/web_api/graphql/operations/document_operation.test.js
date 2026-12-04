import { DocumentOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/document_operation.js'

describe('DocumentOperation', () => {
  describe('.definition', () => {
    test('takes null for a document that is not in the cloud (DM-10)', () => {
      expect(DocumentOperation.definition.nullable).toBe(true)
    })
  })
})
