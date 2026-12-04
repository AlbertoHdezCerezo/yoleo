import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { CreateFolderOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/create_folder_operation.js'
import { OperationsRegistry } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { operationsSent, RECORDED_OPERATIONS, webApiClients, webCloudStub } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }

// Runs CreateFolder's input validations against a cloud holding `library`; the cloud keeps the requests.
async function validating (input, library = [BOOKS, OLD]) {
  const cloud = webCloudStub({ library })
  const context = { graphqlClient: webApiClients({ fetch: cloud.fetch }).graphqlClient, operations: OperationsRegistry }
  const error = await CreateFolderOperation.validateInput(input, context).catch((error) => error)
  return { error, sent: operationsSent(cloud.requests) }
}

describe('CreateFolderOperation', () => {
  describe('.bodyFor', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(CreateFolderOperation.bodyFor(RECORDED_OPERATIONS.CreateFolder.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.CreateFolder.variables)
    })
  })

  describe('.validateInput', () => {
    test('passes a name inside the top level, sending nothing', async () => {
      expect(await validating({ name: 'Novels', parentId: 'root' })).toEqual({ error: undefined, sent: [] })
    })

    test('passes a name inside a folder outside the trash, after listing the folders', async () => {
      expect(await validating({ name: 'Novels', parentId: BOOKS.id })).toEqual({ error: undefined, sent: ['Folders'] })
    })

    test('refuses an empty name first, sending nothing', async () => {
      const { error, sent } = await validating({ name: '', parentId: OLD.id })

      expect(error).toBeInstanceOf(WebApi.ArgumentError)
      expect(sent).toEqual([])
    })

    test('refuses a parent in the trash', async () => {
      expect((await validating({ name: 'Novels', parentId: OLD.id })).error).toBeInstanceOf(WebApi.ArgumentError)
    })
  })

  describe('.validateResult', () => {
    const input = { name: 'Novels', parentId: BOOKS.id }

    test('passes the folder sent', () => {
      expect(() => CreateFolderOperation.validateResult({ id: 'f', ...input }, input)).not.toThrow()
    })

    test.each([
      ['another name', { name: 'Other' }],
      ['another parent', { parentId: 'root' }]
    ])('fails with a ProtocolError on %s', (_, change) => {
      expect(() => CreateFolderOperation.validateResult({ id: 'f', ...input, ...change }, input)).toThrow(WebApi.ProtocolError)
    })
  })
})
