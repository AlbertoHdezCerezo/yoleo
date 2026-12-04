import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { OperationsRegistry } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { FAKE_USER, RECORDED_OPERATIONS, RECORDED_USER } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

const operations = Object.values(OperationsRegistry).filter((value) => value instanceof GraphqlOperation)

// The operations recorded with an answer: reading it proves every field asked for is in it.
const answered = operations.filter(({ name }) => RECORDED_OPERATIONS[name].response)

describe('OperationsRegistry', () => {
  describe('.URL', () => {
    test('is the web app\'s GraphQL API', () => {
      expect(OperationsRegistry.URL).toBe('https://app.remarkable.com/api/graphql')
    })
  })

  test.each(operations.map((operation) => [operation.name, operation]))('sends %s as the kind of operation the web app recorded', (name, operation) => {
    const [kind] = RECORDED_OPERATIONS[name].query.split(' ')

    expect(operation.text.startsWith(`${kind} ${name}`)).toBe(true)
  })

  test.each(answered.map((operation) => [operation.name, operation]))('asks %s only for fields its recorded answer has', (name, operation) => {
    const recorded = RECORDED_OPERATIONS[name].response.data[operation.field]

    expect(() => operation.returns.fromGraphql(recorded)).not.toThrow()
  })

  describe('.USER', () => {
    test('asks only for fields the web app\'s recorded query asks for (User is recorded signed out only, with no user)', () => {
      UserNode.definition.fields.forEach(({ name: field }) => {
        expect(RECORDED_USER.query).toMatch(new RegExp(`^\\s+${field}$`, 'm'))
      })
    })

    test('is signed out on the recorded signed-out answer', () => {
      expect(OperationsRegistry.USER.isSignedOut(RECORDED_USER.signedOutResponse.data)).toBe(true)
    })

    test('is signed in when there is a user', () => {
      expect(OperationsRegistry.USER.isSignedOut({ user: FAKE_USER })).toBe(false)
    })
  })

  describe('.DOCUMENT', () => {
    test('takes null for a document that is not in the cloud', () => {
      expect(OperationsRegistry.DOCUMENT.nullable).toBe(true)
    })
  })

  describe('.CREATE_FOLDER', () => {
    test('sends its input as the recorded `input` variable', () => {
      const [{ variables }] = JSON.parse(OperationsRegistry.CREATE_FOLDER.bodyFor(RECORDED_OPERATIONS.CreateFolder.variables.input))

      expect(variables).toEqual(RECORDED_OPERATIONS.CreateFolder.variables)
    })
  })
})
