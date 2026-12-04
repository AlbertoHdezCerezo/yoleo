import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { OperationsRegistry } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { RECORDED_OPERATIONS } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const operations = Object.values(OperationsRegistry).filter((value) => value.prototype instanceof GraphqlOperation)

// The operations recorded with an answer: reading it proves every field asked for is in it.
const answered = operations.filter(({ operationName }) => RECORDED_OPERATIONS[operationName].response)

describe('OperationsRegistry', () => {
  describe('.URL', () => {
    test('is the web app\'s GraphQL API', () => {
      expect(OperationsRegistry.URL).toBe('https://app.remarkable.com/api/graphql')
    })
  })

  test.each(operations.map((operation) => [operation.operationName, operation]))('sends %s as the kind of operation the web app recorded', (name, operation) => {
    const [kind] = RECORDED_OPERATIONS[name].query.split(' ')

    expect(operation.text.startsWith(`${kind} ${name}`)).toBe(true)
  })

  test.each(answered.map((operation) => [operation.operationName, operation]))('asks %s only for fields its recorded answer has', (name, operation) => {
    const { endpoint, returns } = operation.definition

    expect(() => returns.fromGraphql(RECORDED_OPERATIONS[name].response.data[endpoint])).not.toThrow()
  })
})
