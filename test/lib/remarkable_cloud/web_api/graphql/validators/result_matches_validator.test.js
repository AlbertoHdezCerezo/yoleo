import { ResultMatchesValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/result_matches_validator.js'
import { AFTER_OPERATION_ENDS } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'
import { RunContext } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'

const INPUT = { name: 'Books', parentId: 'root' }
const answered = (result) => new RunContext({ input: INPUT, graphqlClient: null, operations: null }).withResult(result)

describe('ResultMatchesValidator', () => {
  describe('.on', () => {
    test('runs after the operation ends', () => {
      expect(ResultMatchesValidator.on).toBe(AFTER_OPERATION_ENDS)
    })
  })

  describe('#validate', () => {
    test('finds nothing wrong when the result holds every value as it was sent', () => {
      expect(new ResultMatchesValidator('name', 'parentId').validate(answered({ id: 'folder-1', ...INPUT }))).toBeUndefined()
    })

    test.each([
      ['name', { name: 'Other', parentId: 'root' }],
      ['parentId', { name: 'Books', parentId: null }]
    ])('reports a failure when its %s is another', (_, result) => {
      expect(new ResultMatchesValidator('name', 'parentId').validate(answered(result))).toEqual(expect.any(String))
    })
  })
})
