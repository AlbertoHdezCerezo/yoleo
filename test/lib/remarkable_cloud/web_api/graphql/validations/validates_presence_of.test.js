import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { validatesPresenceOf } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validations/validates_presence_of.js'

describe('validatesPresenceOf', () => {
  test('passes when the value is there', () => {
    expect(() => validatesPresenceOf('name').validate({ name: 'Books' })).not.toThrow()
  })

  test.each([
    ['empty', { name: '' }],
    ['missing', {}]
  ])('fails with an ArgumentError when the value is %s', (_, input) => {
    expect(() => validatesPresenceOf('name').validate(input)).toThrow(WebApi.ArgumentError)
  })
})
