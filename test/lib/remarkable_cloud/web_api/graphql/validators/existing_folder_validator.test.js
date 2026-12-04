import { ExistingFolderValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/existing_folder_validator.js'
import { BEFORE_OPERATION_STARTS } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'
import { RunContext } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'
import { OperationsRegistry } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { operationsSent, webApiClients, webCloudStub } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const NOVELS = { id: 'c0440000-0000-4000-8000-000000000002', type: 'folder', name: 'Novels', parentId: BOOKS.id }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }
const LIBRARY = [BOOKS, NOVELS, OLD, INSIDE_OLD]

// What the validator finds about `parentId`, against the cloud's library; the cloud keeps the requests.
const validateParentOf = (cloud, parentId) => new ExistingFolderValidator('parentId').validate(new RunContext({
  input: { parentId },
  graphqlClient: webApiClients({ fetch: cloud.fetch }).graphqlClient,
  operations: OperationsRegistry
}))

describe('ExistingFolderValidator', () => {
  describe('.on', () => {
    test('runs before the operation starts', () => {
      expect(ExistingFolderValidator.on).toBe(BEFORE_OPERATION_STARTS)
    })
  })

  describe('#validate', () => {
    test('finds nothing wrong with the top level, sending nothing', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      await expect(validateParentOf(cloud, 'root')).resolves.toBeUndefined()
      expect(cloud.requests).toEqual([])
    })

    test('finds nothing wrong with a folder outside the trash, nested ones too, sending only Folders', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      await expect(validateParentOf(cloud, NOVELS.id)).resolves.toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
    })

    test('reads every page of folders, 100 at a time', async () => {
      const library = Array.from({ length: 150 }, (_, n) => ({ id: `folder-${n}`, type: 'folder', name: `Folder ${n}`, parentId: null }))
      const cloud = webCloudStub({ library })

      await expect(validateParentOf(cloud, 'folder-149')).resolves.toBeUndefined()
      expect(cloud.requests.map(({ body }) => JSON.parse(body)[0].variables)).toEqual([
        { limit: 100, offset: 0 },
        { limit: 100, offset: 100 }
      ])
    })

    test.each([
      ['deleted', 'f00d0000-0000-4000-8000-000000000009'],
      ['in the trash', OLD.id],
      ['under a trashed folder', INSIDE_OLD.id]
    ])('reports a failure when the folder is %s', async (_, parentId) => {
      await expect(validateParentOf(webCloudStub({ library: LIBRARY }), parentId)).resolves.toEqual(expect.any(String))
    })
  })
})
