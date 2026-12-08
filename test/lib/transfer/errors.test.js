import { TransferError, NetworkError, SiteRefusedError, FileTooLargeError, DownloadInterruptedError } from '../../../src/lib/transfer/errors.js'
import { PartialDownload } from '../../../src/lib/transfer/partial_download.js'

const partial = new PartialDownload({ bytes: new Blob(['%PDF']), etag: '"v1"', lastModified: null })

describe.each([
  ['TransferError', () => new TransferError('went wrong'), 'TransferError', false],
  ['NetworkError', () => new NetworkError('went wrong'), 'Transfer.NetworkError', true],
  ['SiteRefusedError', () => new SiteRefusedError('went wrong', { status: 403 }), 'Transfer.SiteRefusedError', false],
  ['FileTooLargeError', () => new FileTooLargeError('went wrong', { size: 12, limit: 10 }), 'Transfer.FileTooLargeError', false],
  ['DownloadInterruptedError', () => new DownloadInterruptedError('went wrong', { reason: 'paused', partial }), 'Transfer.DownloadInterruptedError', false]
])('%s', (_, build, name, retryable) => {
  describe('constructor', () => {
    test('builds a TransferError with its message', () => {
      const error = build()

      expect(error).toBeInstanceOf(TransferError)
      expect(error.message).toBe('went wrong')
    })
  })

  describe('#name', () => {
    test(`is ${name}`, () => {
      expect(build().name).toBe(name)
    })
  })

  describe('#retryable', () => {
    test(`is ${retryable}`, () => {
      expect(build().retryable).toBe(retryable)
    })
  })
})

describe('TransferError', () => {
  describe('constructor', () => {
    test('keeps the original error', () => {
      const cause = new TypeError('Failed to fetch')

      expect(new NetworkError('no answer', { cause }).cause).toBe(cause)
    })

    test('has no cause without one', () => {
      expect(new NetworkError('no answer')).not.toHaveProperty('cause')
    })
  })
})

describe('SiteRefusedError', () => {
  describe('#status', () => {
    test('is the site\'s HTTP status', () => {
      expect(new SiteRefusedError('HTTP 403', { status: 403 }).status).toBe(403)
    })
  })
})

describe('FileTooLargeError', () => {
  describe('#size', () => {
    test('is the file\'s size as far as it is known', () => {
      expect(new FileTooLargeError('too large', { size: 12, limit: 10 }).size).toBe(12)
    })
  })

  describe('#limit', () => {
    test('is the size it went over', () => {
      expect(new FileTooLargeError('too large', { size: 12, limit: 10 }).limit).toBe(10)
    })
  })
})

describe('DownloadInterruptedError', () => {
  describe('#reason', () => {
    test('is the signal\'s reason, unchanged', () => {
      const reason = new Error('paused by the user')

      expect(new DownloadInterruptedError('stopped', { reason, partial }).reason).toBe(reason)
    })
  })

  describe('#partial', () => {
    test('is what the download had fetched', () => {
      expect(new DownloadInterruptedError('stopped', { reason: 'paused', partial }).partial).toBe(partial)
    })
  })
})
