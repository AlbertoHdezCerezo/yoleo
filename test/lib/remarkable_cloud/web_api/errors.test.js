import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import {
  NetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  FileTooLargeError,
  DocumentGoneError
} from '../../../../src/lib/remarkable_cloud/web_api/errors.js'

describe.each([
  ['NetworkError', NetworkError, true],
  ['AccessLostError', AccessLostError, false],
  ['ProtocolError', ProtocolError, false],
  ['CloudRejectedError', CloudRejectedError, false],
  ['FileTooLargeError', FileTooLargeError, false],
  ['DocumentGoneError', DocumentGoneError, false]
])('%s', (kind, Kind, retryable) => {
  describe('constructor', () => {
    test(`builds a BaseApi.${kind} with its message and original error`, () => {
      const cause = new Error('original')
      const error = new Kind('went wrong', { cause })

      expect(error).toBeInstanceOf(BaseApi[kind])
      expect(error.message).toBe('went wrong')
      expect(error.cause).toBe(cause)
    })
  })

  describe('#name', () => {
    test(`is WebApi.${kind}`, () => {
      expect(new Kind('went wrong').name).toBe(`WebApi.${kind}`)
    })
  })

  describe('#retryable', () => {
    test(`is ${retryable}`, () => {
      expect(new Kind('went wrong').retryable).toBe(retryable)
    })
  })
})

describe('AccessLostError', () => {
  describe('#reason', () => {
    test('is how the access was lost', () => {
      expect(new AccessLostError('signed out', { reason: 'signed-out' }).reason).toBe('signed-out')
    })
  })
})

describe('CloudRejectedError', () => {
  describe('#code', () => {
    test('is the GraphQL error\'s code', () => {
      expect(new CloudRejectedError('rejected', { code: 'VALIDATION_ERROR' }).code).toBe('VALIDATION_ERROR')
    })
  })
})

describe('FileTooLargeError', () => {
  describe('#size', () => {
    test('is the file\'s size, in bytes', () => {
      expect(new FileTooLargeError('too large', { size: 209715201, limit: 209715200 }).size).toBe(209715201)
    })
  })

  describe('#limit', () => {
    test('is the largest file the cloud accepts, in bytes', () => {
      expect(new FileTooLargeError('too large', { size: 209715201, limit: 209715200 }).limit).toBe(209715200)
    })
  })
})
