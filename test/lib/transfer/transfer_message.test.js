/** @jest-environment node */
import { jest } from '@jest/globals'
import { FileTooLargeError, NetworkError, SiteRefusedError, TransferError } from '../../../src/lib/transfer/index.js'
import { TransferCommand, TransferProgress, TransferReply } from '../../../src/lib/transfer/transfer_message.js'
import * as WebApiErrors from '../../../src/lib/remarkable_cloud/web_api/errors.js'

const LINK = 'https://site.example/private/report-fixture.pdf'

// What Chrome's messaging does to a message on the way: it is sent as JSON.
const acrossChrome = (message) => JSON.parse(JSON.stringify(message))

// What `act` throws.
function thrownBy (act) {
  try {
    act()
  } catch (error) {
    return error
  }
}

// A host whose methods only record their calls.
function aHost () {
  return {
    download: jest.fn(async () => 'downloaded'),
    upload: jest.fn(async () => 'uploaded'),
    release: jest.fn(async () => undefined),
    abort: jest.fn(async () => undefined)
  }
}

describe('TransferCommand', () => {
  describe('.fromMessage', () => {
    test('builds the command a message carries', () => {
      const message = acrossChrome(TransferCommand.upload('job-1', { folderPath: '/YoLeo', name: 'Dune' }).toMessage())

      expect(TransferCommand.fromMessage(message)).toEqual(TransferCommand.upload('job-1', { folderPath: '/YoLeo', name: 'Dune' }))
    })

    test('reads a limit of Infinity, which crosses Chrome as null, as no limit', () => {
      const message = acrossChrome(TransferCommand.download('job-1', LINK, { maxBytes: Infinity }).toMessage())

      expect(TransferCommand.fromMessage(message).maxBytes).toBeUndefined()
    })

    test.each([
      ['an event', { kind: 'event', name: 'downloads.start' }],
      ['a command it does not know', { kind: 'transfer', command: 'delete', jobId: 'job-1' }],
      ['progress', new TransferProgress({ jobId: 'job-1', done: 1, total: 2 }).toMessage()],
      ['nothing', undefined]
    ])('returns null for %s', (_what, message) => {
      expect(TransferCommand.fromMessage(message)).toBeNull()
    })
  })

  describe('#runOn', () => {
    test('calls the host\'s method for the command, and resolves with what it does', async () => {
      const host = aHost()
      const onProgress = () => {}

      const result = await TransferCommand.download('job-1', LINK, { maxBytes: 10 }).runOn(host, onProgress)

      expect(result).toBe('downloaded')
      expect(host.download).toHaveBeenCalledWith('job-1', LINK, { maxBytes: 10, onProgress })
    })

    test.each([
      ['upload', TransferCommand.upload('job-1', { folderPath: '/YoLeo', name: 'Dune' }), ['job-1', { folderPath: '/YoLeo', name: 'Dune', onProgress: expect.any(Function) }]],
      ['release', TransferCommand.release('job-1'), ['job-1']],
      ['abort', TransferCommand.abort('job-1'), ['job-1']]
    ])('calls the host\'s %s', async (method, command, args) => {
      const host = aHost()

      await command.runOn(host, () => {})

      expect(host[method]).toHaveBeenCalledWith(...args)
    })
  })
})

describe('TransferProgress', () => {
  describe('.fromMessage', () => {
    test('builds the job\'s progress a message carries', () => {
      const message = acrossChrome(new TransferProgress({ jobId: 'job-1', done: 8, total: null }).toMessage())

      expect(TransferProgress.fromMessage(message, 'job-1')).toEqual(new TransferProgress({ jobId: 'job-1', done: 8, total: null }))
    })

    test.each([
      ['another job\'s progress', new TransferProgress({ jobId: 'job-2', done: 8, total: 16 }).toMessage()],
      ['a command', TransferCommand.release('job-1').toMessage()],
      ['nothing', undefined]
    ])('returns null for %s', (_what, message) => {
      expect(TransferProgress.fromMessage(message, 'job-1')).toBeNull()
    })
  })
})

describe('TransferReply', () => {
  // The reply as the background builds it again, after crossing Chrome.
  const received = (reply) => TransferReply.fromMessage(acrossChrome(reply.toMessage()))

  describe('.resolved', () => {
    test('carries the value', () => {
      expect(received(TransferReply.resolved({ jobId: 'job-1', size: 16, type: '' })).unwrap()).toEqual({ jobId: 'job-1', size: 16, type: '' })
    })
  })

  describe('.failed', () => {
    test.each([
      ['NetworkError', new NetworkError('HTTP 503'), {}],
      ['SiteRefusedError', new SiteRefusedError('HTTP 404', { status: 404 }), { status: 404 }],
      ['FileTooLargeError', new FileTooLargeError('too large', { size: 16, limit: 10 }), { size: 16, limit: 10 }],
      ['WebApi.AccessLostError', new WebApiErrors.AccessLostError('signed out', { reason: 'signed-out' }), { reason: 'signed-out' }],
      ['WebApi.CloudRejectedError', new WebApiErrors.CloudRejectedError('refused', { code: 'VALIDATION_ERROR' }), { code: 'VALIDATION_ERROR' }],
      ['WebApi.FileTooLargeError', new WebApiErrors.FileTooLargeError('too large', { size: 16, limit: 8 }), { size: 16, limit: 8 }]
    ])('carries a %s, built again as its class with its fields', (_kind, error, fields) => {
      const rebuilt = thrownBy(() => received(TransferReply.failed(error)).unwrap())

      expect(rebuilt).toBeInstanceOf(error.constructor)
      expect(rebuilt).toMatchObject({ name: error.name, message: error.message, retryable: error.retryable, ...fields })
    })

    test('carries an error of another kind as a TransferError, without its message', () => {
      const error = new TypeError(`Invalid URL: ${LINK}`)

      const reply = acrossChrome(TransferReply.failed(error).toMessage())

      expect(() => TransferReply.fromMessage(reply).unwrap()).toThrow(TransferError)
      expect(JSON.stringify(reply)).not.toContain(LINK)
    })
  })

  describe('.fromMessage', () => {
    test.each([
      ['a command', TransferCommand.release('job-1').toMessage()],
      ['an event', { kind: 'event', ok: true }],
      ['nothing', undefined]
    ])('returns null for %s', (_what, message) => {
      expect(TransferReply.fromMessage(message)).toBeNull()
    })
  })
})
