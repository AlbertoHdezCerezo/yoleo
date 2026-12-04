import { PresenceValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/presence_validator.js'
import { BEFORE_OPERATION_STARTS } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'
import { RunContext } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'

const contextFor = (input) => new RunContext({ input, graphqlClient: null, operations: null })

describe('PresenceValidator', () => {
  describe('.on', () => {
    test('runs before the operation starts', () => {
      expect(PresenceValidator.on).toBe(BEFORE_OPERATION_STARTS)
    })
  })

  describe('#validate', () => {
    test('finds nothing wrong when the value is there', () => {
      expect(new PresenceValidator('name').validate(contextFor({ name: 'Books' }))).toBeUndefined()
    })

    test.each([
      ['empty', { name: '' }],
      ['missing', {}]
    ])('reports a failure when the value is %s', (_, input) => {
      expect(new PresenceValidator('name').validate(contextFor(input))).toEqual(expect.any(String))
    })
  })
})
