import { jest } from '@jest/globals'
import { SEND_CONCURRENCY, SendStage } from '../../../../src/app/downloads/stages/send_stage.js'
import { NoAccountError } from '../../../../src/app/models/errors.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { Pipeline, StageFailure } from '../../../../src/lib/pipeline/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { HeldFile, TransferError } from '../../../../src/lib/transfer/index.js'
import { savedAttempt, useVault } from '../../../support/models/attempts.js'
import { FakeTransferHost } from '../../../support/transfer/fake_transfer_host.js'
import { Attempt } from '../../../../src/app/models/attempt.js'

const ACCOUNT_ID = 'account-id-fixture'
const FOLDER_PATH = '/YoLeo/Papers'
const NAME = 'Attention is all you need'
const file = new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' })
const context = { attemptId: null, file, accountId: ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME }

// The attempt the job runs, saved afresh for each test: the stage records on it.
beforeEach(async () => {
  await useVault()
  context.attemptId = (await savedAttempt()).id
})

// Runs a SendStage sending through `transfers`, for the job `job-1`.
function runStage ({ transfers = new FakeTransferHost(), online = true, input = context, onProgress = () => {} } = {}) {
  const stage = new SendStage({ transfers, isOnline: () => online })
  return stage.run(input, { jobId: 'job-1', onProgress, signal: new AbortController().signal, resuming: false })
}

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

/** Resolves once `condition()` holds, letting the event loop turn in between: the logger writes on its own time. */
async function eventually (condition, turns = 100) {
  if (await condition()) return
  if (turns === 0) throw new Error('the condition never held')

  await queuedTasksRun()
  return eventually(condition, turns - 1)
}

// What the stage fails with when the transfer host's upload rejects with `error`.
async function failureFor (error, { online = true } = {}) {
  const failure = await runStage({ transfers: new FakeTransferHost({ uploadError: error }), online }).catch((thrown) => thrown)
  expect(failure).toBeInstanceOf(StageFailure)
  return failure
}

describe('SEND_CONCURRENCY', () => {
  test('sends one download at a time in the send lane', () => {
    expect(SEND_CONCURRENCY).toBe(1)
  })
})

describe('SendStage', () => {
  describe('.definition', () => {
    const { definition } = SendStage

    test('is named send, with the label the user sees', () => {
      expect(definition.name).toBe('send')
      expect(definition.label).toBe('Sending to your reMarkable')
    })

    test.each([
      ['NO_ACCOUNT', true, false],
      ['NO_CONNECTION', true, true],
      ['CLOUD_UNREACHABLE', true, true],
      ['ACCESS_LOST', true, false],
      ['OTHER_ACCOUNT', true, false],
      ['OVER_CLOUD_LIMIT', false, false],
      ['CLOUD_REFUSED', false, false],
      ['CLOUD_CHANGED', false, false]
    ])('fails for %s, retryable: %s, transient: %s', (reason, retryable, transient) => {
      expect(definition.retryable(reason)).toBe(retryable)
      expect(definition.transient(reason)).toBe(transient)
    })

    test('allows neither pausing nor cancelling: once sending starts, it finishes', () => {
      expect(definition.pausable).toBe(false)
      expect(definition.cancellable).toBe(false)
    })
  })

  describe('constructor', () => {
    const onLine = Object.getOwnPropertyDescriptor(navigator, 'onLine')
    const setOnLine = (value) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

    afterEach(() => {
      if (onLine === undefined) delete navigator.onLine
      else Object.defineProperty(navigator, 'onLine', onLine)
    })

    test.each([
      [true, 'CLOUD_UNREACHABLE'],
      [false, 'NO_CONNECTION']
    ])('reads whether the browser is online from navigator.onLine unless told: %s → %s', async (online, reason) => {
      setOnLine(online)
      const stage = new SendStage({ transfers: new FakeTransferHost({ uploadError: new WebApi.NetworkError('no answer') }) })

      await expect(stage.run(context, { jobId: 'job-1', onProgress: () => {} })).rejects.toMatchObject({ reason })
    })
  })

  describe('.using', () => {
    const job = { id: 'job-1', input: context }
    const run = (Stage, { store = new MemoryLogStore() } = {}) => new Pipeline({ stages: [Stage], wait: async () => {} })
      .run(job, { logger: new Logger({ store }), onChange: () => {} })

    test('builds a stage class the pipeline runs, sending through the given host', async () => {
      const transfers = new FakeTransferHost({ documentId: 'document-7' })

      const outcome = await run(SendStage.using({ transfers }))

      expect(outcome.status).toBe('succeeded')
      expect(outcome.output.documentId).toBe('document-7')
      expect(transfers.uploads).toHaveLength(1)
    })

    test('builds a stage class asking the given isOnline', async () => {
      const transfers = new FakeTransferHost({ uploadError: new WebApi.NetworkError('no answer') })

      const outcome = await run(SendStage.using({ transfers, isOnline: () => false }))

      expect(outcome.failure).toMatchObject({ stage: 'send', reason: 'NO_CONNECTION', retryable: true, transient: true })
    })

    test('leaves an error that is not a send\'s to the pipeline, which fails the job as INTERNAL', async () => {
      const transfers = new FakeTransferHost({ uploadError: new TransferError('job job-1 holds no file') })

      const outcome = await run(SendStage.using({ transfers }))

      expect(outcome.failure).toMatchObject({ stage: 'send', reason: 'INTERNAL', retryable: false })
    })

    test('logs neither the folder path nor the name when the send fails', async () => {
      const store = new MemoryLogStore()
      const transfers = new FakeTransferHost({ uploadError: new WebApi.CloudRejectedError('refused', { code: 'VALIDATION_ERROR' }) })

      await run(SendStage.using({ transfers }), { store })

      expect(store.list().length).toBeGreaterThan(0)
      const logged = JSON.stringify(store.list())
      expect(logged).not.toContain('YoLeo/Papers')
      expect(logged).not.toContain(NAME)
    })
  })

  describe('#run', () => {
    test('has the host send the job\'s file to the account, in the folder, under the name, typed by the format', async () => {
      const transfers = new FakeTransferHost()

      await runStage({ transfers })

      expect(transfers.uploads).toEqual([{ jobId: 'job-1', accountId: ACCOUNT_ID, format: 'pdf', folderPath: FOLDER_PATH, name: NAME }])
    })

    test('resolves with the new document\'s id', async () => {
      const transfers = new FakeTransferHost({ documentId: 'document-7' })

      await expect(runStage({ transfers })).resolves.toEqual({ documentId: 'document-7' })
    })

    test('records the new document on the attempt', async () => {
      await runStage({ transfers: new FakeTransferHost({ documentId: 'document-7' }) })

      expect((await Attempt.find(context.attemptId)).documentId).toBe('document-7')
    })

    test('records the progress on the attempt, the last one once sent', async () => {
      const transfers = new FakeTransferHost({ uploadProgress: [{ done: 8, total: 16 }, { done: 16, total: 16 }] })

      await runStage({ transfers })

      expect((await Attempt.find(context.attemptId)).progress).toEqual({ done: 16, total: 16 })
    })

    test('resolves with the document all the same when the attempt cannot record it, and logs it on the attempt', async () => {
      const attempt = await Attempt.find(context.attemptId)
      attempt.state = 'cancelled'
      await attempt.save()

      await expect(runStage({ transfers: new FakeTransferHost({ documentId: 'document-7' }) })).resolves.toEqual({ documentId: 'document-7' })
      await eventually(async () => (await attempt.logs()).length > 0)
      expect(await attempt.logs()).toContainEqual(expect.objectContaining({ level: 'error', context: expect.objectContaining({ stage: 'send' }) }))
    })

    test('records no document on the attempt when the send fails', async () => {
      await failureFor(new BaseApi.CloudRejectedError('refused'))

      expect((await Attempt.find(context.attemptId)).documentId).toBeNull()
    })

    test('reports the progress as it comes, with the fraction done', async () => {
      const transfers = new FakeTransferHost({ uploadProgress: [{ done: 8, total: 16 }, { done: 16, total: 16 }] })
      const onProgress = jest.fn()

      await runStage({ transfers, onProgress })

      expect(onProgress.mock.calls).toEqual([
        [{ fraction: 0.5, done: 8, total: 16 }],
        [{ fraction: 1, done: 16, total: 16 }]
      ])
    })

    describe('with no account connected', () => {
      test('fails for NO_ACCOUNT, retryable and not transient', async () => {
        const failure = await runStage({ input: { ...context, accountId: null } }).catch((thrown) => thrown)

        expect(failure).toBeInstanceOf(StageFailure)
        expect(failure).toMatchObject({ stage: 'send', reason: 'NO_ACCOUNT', retryable: true, transient: false })
      })

      test('never has the host send', async () => {
        const transfers = new FakeTransferHost()

        await runStage({ transfers, input: { ...context, accountId: null } }).catch(() => {})

        expect(transfers.uploads).toEqual([])
      })
    })

    describe('when the send fails', () => {
      test.each([
        ['NO_ACCOUNT', 'the account disconnected since the download was queued', new NoAccountError('no account'), true, { kind: 'NoAccountError' }],
        ['NO_CONNECTION', 'a network error while offline', new WebApi.NetworkError('no connection'), false, { kind: 'WebApi.NetworkError' }],
        ['CLOUD_UNREACHABLE', 'a network error while online', new WebApi.NetworkError('HTTP 503'), true, { kind: 'WebApi.NetworkError' }],
        [
          'ACCESS_LOST', 'the account signed out',
          new WebApi.AccessLostError('signed out', { reason: 'signed-out' }), true, { kind: 'WebApi.AccessLostError', reason: 'signed-out' }
        ],
        [
          'OTHER_ACCOUNT', 'another account signed in',
          new WebApi.AccessLostError('another account', { reason: 'another-account' }), true, { kind: 'WebApi.AccessLostError', reason: 'another-account' }
        ],
        [
          'OTHER_ACCOUNT', 'the host kept another account than the one expected',
          new BaseApi.AccessLostError('another account', { reason: 'another-account' }), true, { kind: 'BaseApi.AccessLostError', reason: 'another-account' }
        ],
        ['OVER_CLOUD_LIMIT', 'a file over the cloud\'s limit', new WebApi.FileTooLargeError('too large'), true, { kind: 'WebApi.FileTooLargeError' }],
        [
          'CLOUD_REFUSED', 'the cloud refusing the file',
          new WebApi.CloudRejectedError('refused', { code: 'VALIDATION_ERROR' }), true, { kind: 'WebApi.CloudRejectedError' }
        ],
        ['CLOUD_CHANGED', 'an answer YoLeo no longer understands', new WebApi.ProtocolError('not JSON'), true, { kind: 'WebApi.ProtocolError' }]
      ])('fails for %s on %s, with its details', async (reason, _, error, online, details) => {
        const failure = await failureFor(error, { online })

        expect(failure).toMatchObject({
          stage: 'send',
          reason,
          retryable: SendStage.definition.retryable(reason),
          transient: SendStage.definition.transient(reason),
          details
        })
      })

      test('puts neither the folder path nor the name in the failure\'s details', async () => {
        const failures = await Promise.all([
          failureFor(new WebApi.NetworkError('no answer')),
          failureFor(new WebApi.AccessLostError('another account', { reason: 'another-account' })),
          failureFor(new WebApi.FileTooLargeError('too large')),
          failureFor(new WebApi.CloudRejectedError('refused')),
          failureFor(new WebApi.ProtocolError('not JSON'))
        ])

        failures.forEach((failure) => {
          expect(JSON.stringify(failure)).not.toContain('YoLeo/Papers')
          expect(JSON.stringify(failure)).not.toContain(NAME)
        })
      })

      test('rethrows any other error unchanged', async () => {
        const error = new TransferError('job job-1 holds no file')

        await expect(runStage({ transfers: new FakeTransferHost({ uploadError: error }) })).rejects.toBe(error)
      })
    })
  })
})
