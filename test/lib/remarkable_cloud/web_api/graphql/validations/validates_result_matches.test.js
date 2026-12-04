import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { validatesResultMatches } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validations/validates_result_matches.js'

const INPUT = { name: 'Books', parentId: 'root' }

describe('validatesResultMatches', () => {
  test('passes when the result holds every value as it was sent', () => {
    expect(() => validatesResultMatches('name', 'parentId').validate({ id: 'folder-1', ...INPUT }, INPUT)).not.toThrow()
  })

  test.each([
    ['name', { name: 'Other', parentId: 'root' }],
    ['parentId', { name: 'Books', parentId: null }]
  ])('fails with a ProtocolError when its %s is another', (_, result) => {
    expect(() => validatesResultMatches('name', 'parentId').validate(result, INPUT)).toThrow(WebApi.ProtocolError)
  })
})
