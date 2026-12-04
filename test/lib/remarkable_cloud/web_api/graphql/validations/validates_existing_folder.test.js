import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { validatesExistingFolder } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validations/validates_existing_folder.js'
import { OperationsRegistry } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { operationsSent, webApiClients, webCloudStub } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const NOVELS = { id: 'c0440000-0000-4000-8000-000000000002', type: 'folder', name: 'Novels', parentId: BOOKS.id }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }
const LIBRARY = [BOOKS, NOVELS, OLD, INSIDE_OLD]

// Validates that `parentId` is an existing folder of the cloud's library; the cloud keeps the requests.
const validateParentOf = (cloud, parentId) =>
  validatesExistingFolder('parentId').validate({ parentId }, { graphqlClient: webApiClients({ fetch: cloud.fetch }).graphqlClient, operations: OperationsRegistry })

describe('validatesExistingFolder', () => {
  test('passes for the top level, sending nothing', async () => {
    const cloud = webCloudStub({ library: LIBRARY })

    await expect(validateParentOf(cloud, 'root')).resolves.toBeUndefined()
    expect(cloud.requests).toEqual([])
  })

  test('passes for a folder outside the trash, nested ones too, sending only Folders', async () => {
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
  ])('fails with an ArgumentError when the folder is %s', async (_, parentId) => {
    await expect(validateParentOf(webCloudStub({ library: LIBRARY }), parentId)).rejects.toThrow(WebApi.ArgumentError)
  })
})
