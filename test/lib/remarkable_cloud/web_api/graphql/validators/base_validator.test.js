import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import {
  AFTER_OPERATION_ENDS,
  BaseValidator,
  BEFORE_OPERATION_STARTS
} from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'

describe('BaseValidator', () => {
  describe('.on', () => {
    test('runs before the operation starts unless a validator says otherwise', () => {
      expect(BaseValidator.on).toBe(BEFORE_OPERATION_STARTS)
    })

    test('names the two moments apart', () => {
      expect(AFTER_OPERATION_ENDS).not.toBe(BEFORE_OPERATION_STARTS)
    })
  })

  describe('#validate', () => {
    test('is left to each validator', () => {
      expect(() => new BaseValidator().validate({})).toThrow(WebApi.NotImplementedError)
    })
  })
})
