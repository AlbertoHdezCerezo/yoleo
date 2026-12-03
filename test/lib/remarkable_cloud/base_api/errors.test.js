import {
  CloudError,
  NetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  FileTooLargeError,
  DocumentGoneError,
  ArgumentError,
  NotImplementedError
} from '../../../../src/lib/remarkable_cloud/base_api/errors.js'

describe('CloudError', () => {
  describe('constructor', () => {
    test('keeps the message and the original error', () => {
      const cause = new TypeError('Failed to fetch')
      const error = new CloudError('GetFiles failed', { cause })

      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe('GetFiles failed')
      expect(error.cause).toBe(cause)
    })

    test('has no cause unless given one', () => {
      expect(Object.hasOwn(new CloudError('GetFiles failed'), 'cause')).toBe(false)
    })
  })

  describe('#name', () => {
    test('is BaseApi.CloudError', () => {
      expect(String(new CloudError('GetFiles failed'))).toBe('BaseApi.CloudError: GetFiles failed')
    })
  })

  describe('#retryable', () => {
    test('is false', () => {
      expect(new CloudError('GetFiles failed').retryable).toBe(false)
    })
  })
})

describe.each([
  ['NetworkError', NetworkError, 'BaseApi.NetworkError', true],
  ['AccessLostError', AccessLostError, 'BaseApi.AccessLostError', false],
  ['ProtocolError', ProtocolError, 'BaseApi.ProtocolError', false],
  ['CloudRejectedError', CloudRejectedError, 'BaseApi.CloudRejectedError', false],
  ['FileTooLargeError', FileTooLargeError, 'BaseApi.FileTooLargeError', false],
  ['DocumentGoneError', DocumentGoneError, 'BaseApi.DocumentGoneError', false],
  ['ArgumentError', ArgumentError, 'BaseApi.ArgumentError', false],
  ['NotImplementedError', NotImplementedError, 'BaseApi.NotImplementedError', false]
])('%s', (_, Kind, name, retryable) => {
  describe('constructor', () => {
    test('builds a CloudError with its message and original error', () => {
      const cause = new Error('original')
      const error = new Kind('went wrong', { cause })

      expect(error).toBeInstanceOf(CloudError)
      expect(error.message).toBe('went wrong')
      expect(error.cause).toBe(cause)
    })
  })

  describe('#name', () => {
    test(`is ${name}`, () => {
      expect(new Kind('went wrong').name).toBe(name)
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
      expect(new AccessLostError('session ended', { reason: 'webLoginExpired' }).reason).toBe('webLoginExpired')
    })
  })
})
