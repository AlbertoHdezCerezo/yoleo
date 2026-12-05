import { OperationResponse } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_response.js'
import * as Operations from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import { RECORDED_OPERATIONS } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

// Every file in operations/, through the registry scripts/registries.js writes: a new operation is checked here
// as soon as its file exists.
const operations = Object.values(Operations)

// The operations recorded with an answer: reading it proves every field asked for is in it.
const answered = operations.filter(({ operationName }) => RECORDED_OPERATIONS[operationName].response)

describe('Operations', () => {
  test.each(operations.map((operation) => [operation.operationName, operation]))('sends %s as the kind of operation the web app recorded', (name, operation) => {
    const [kind] = RECORDED_OPERATIONS[name].query.split(' ')

    expect(operation.text.startsWith(`${kind} ${name}`)).toBe(true)
  })

  test.each(answered.map((operation) => [operation.operationName, operation]))('asks %s only for fields its recorded answer has', (name, operation) => {
    const response = new OperationResponse({ operation, status: 200, answer: RECORDED_OPERATIONS[name].response })

    expect(() => response.result).not.toThrow()
  })
})
