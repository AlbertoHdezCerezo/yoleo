import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { CreateFolderOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/create_folder_operation.js'
import { OperationsRegistry } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { RunContext } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'
import {
  AFTER_OPERATION_ENDS,
  BEFORE_OPERATION_STARTS
} from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'
import { operationsSent, RECORDED_OPERATIONS, webApiClients, webCloudStub } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }

// A run of CreateFolder with this input, against a cloud holding `library`, and the cloud.
function aRun (input, library = [BOOKS, OLD]) {
  const cloud = webCloudStub({ library })
  return { cloud, context: new RunContext({ input, graphqlClient: webApiClients({ fetch: cloud.fetch }).graphqlClient, operations: OperationsRegistry }) }
}

// What CreateFolder's validators of before it starts make of `input`, and the operations they sent.
async function validating (input) {
  const { cloud, context } = aRun(input)
  const error = await CreateFolderOperation.validate(BEFORE_OPERATION_STARTS, context).catch((error) => error)
  return { error, sent: operationsSent(cloud.requests) }
}

// What CreateFolder's validators of after it ends make of `result`, for `input`.
const validatingResult = (input, result) =>
  CreateFolderOperation.validate(AFTER_OPERATION_ENDS, aRun(input).context.withResult(result))

describe('CreateFolderOperation', () => {
  describe('.bodyFor', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(CreateFolderOperation.bodyFor(RECORDED_OPERATIONS.CreateFolder.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.CreateFolder.variables)
    })
  })

  describe('.validate', () => {
    describe('before the operation starts', () => {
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

    describe('after the operation ends', () => {
      const input = { name: 'Novels', parentId: BOOKS.id }

      test('passes the folder sent', async () => {
        await expect(validatingResult(input, { id: 'f', ...input })).resolves.toBeUndefined()
      })

      test.each([
        ['another name', { name: 'Other' }],
        ['another parent', { parentId: 'root' }]
      ])('fails with a ProtocolError on %s', async (_, change) => {
        await expect(validatingResult(input, { id: 'f', ...input, ...change })).rejects.toThrow(WebApi.ProtocolError)
      })
    })
  })
})
