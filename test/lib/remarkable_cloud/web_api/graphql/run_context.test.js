import { RunContext } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'
import { OperationsRegistry } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'

const graphqlClient = { name: 'a GraphqlClient' }
const aContext = () => new RunContext({ input: { name: 'Books' }, graphqlClient, operations: OperationsRegistry })

describe('RunContext', () => {
  describe('constructor', () => {
    test('holds the run\'s input, client and registry, with no result yet', () => {
      expect(aContext()).toEqual({ input: { name: 'Books' }, graphqlClient, operations: OperationsRegistry, result: null })
    })

    test('is frozen', () => {
      expect(Object.isFrozen(aContext())).toBe(true)
    })
  })

  describe('#withResult', () => {
    test('is the same run with the result, leaving the original as it was', () => {
      const context = aContext()
      const answered = context.withResult({ id: 'folder-1' })

      expect(answered).toBeInstanceOf(RunContext)
      expect(answered).toEqual({ input: { name: 'Books' }, graphqlClient, operations: OperationsRegistry, result: { id: 'folder-1' } })
      expect(Object.isFrozen(answered)).toBe(true)
      expect(context.result).toBeNull()
    })
  })
})
