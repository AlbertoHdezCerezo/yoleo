import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { OperationsRegistry } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { FAKE_USER, RECORDED_OPERATIONS, RECORDED_USER } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const operations = Object.values(OperationsRegistry).filter((value) => value instanceof GraphqlOperation)

describe('OperationsRegistry', () => {
  describe('.URL', () => {
    test('is the web app\'s GraphQL API', () => {
      expect(OperationsRegistry.URL).toBe('https://app.remarkable.com/api/graphql')
    })
  })

  test.each(operations.map((operation) => [operation.name, operation]))('holds %s as the web app recorded it', (name, operation) => {
    expect(operation.query).toBe(RECORDED_OPERATIONS[name].query)
  })

  describe('.USER', () => {
    test('is the User query', () => {
      expect(OperationsRegistry.USER.name).toBe('User')
    })

    test('is signed out on the recorded signed-out answer', () => {
      expect(OperationsRegistry.USER.isSignedOut(RECORDED_USER.signedOutResponse.data)).toBe(true)
    })

    test('is signed in when there is a user', () => {
      expect(OperationsRegistry.USER.isSignedOut({ user: FAKE_USER })).toBe(false)
    })
  })
})
