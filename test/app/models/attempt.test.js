import { IDBFactory } from 'fake-indexeddb'

import { Account } from '../../../src/app/models/account.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { Download } from '../../../src/app/models/download.js'
import { DownloadStateError } from '../../../src/app/models/errors.js'
import { Job } from '../../../src/app/models/job.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { Database } from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/papers/attention.pdf'
const NAME = 'Attention is all you need'

const at = iso => () => new Date(iso)
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

/** @returns {Promise<Job>} a saved download job with `values` */
async function savedJob (values = {}) {
  const job = new Job({ type: 'download', lane: 'fetch', input: { link: LINK }, queuedAt: '2026-12-08T10:00:00.000Z', ...values })
  await job.save()
  return job
}

/** @returns {Promise<{ download: Download, attempt: Attempt }>} */
async function startedDownload () {
  const download = await Download.start({ link: LINK, name: NAME })
  return { download, attempt: await download.latestAttempt() }
}

/** @returns {Promise<Attempt>} the latest attempt of a download, saved in `state` */
async function attemptIn (state) {
  const { attempt } = await startedDownload()
  attempt.state = state
  await attempt.save()
  return attempt
}

/** @returns {Promise<{ download: Download, attempt: Attempt }>} a download reading, its attempt in the fetch stage */
async function readingDownload () {
  const { download, attempt } = await startedDownload()
  await attempt.recordJob(await savedJob({ status: 'running', step: 'running:fetch' }), { now: at('2026-12-08T10:01:00.000Z') })
  await attempt.recordProgress({ done: 1, total: 4 })
  return { download, attempt }
}

describe('Attempt', () => {
  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'jobs', 'accounts', 'downloadConfigurations', 'logs']
    const database = await Database.open({ version: 1, stores, indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
    await Account.connect({ cloudAccountId: 'auth0|reader-fixture' })
  })

  describe('constructor', () => {
    const validValues = { downloadId: 'download-1', number: 1, folderPath: '/YoLeo', documentName: NAME, configuration: { folderPath: '/YoLeo' }, startedAt: '2026-12-08T10:00:00.000Z' }

    test('starts queued, with no job, progress, failure or document', async () => {
      const attempt = new Attempt(validValues)

      expect(attempt).toMatchObject({ state: 'queued', jobId: null, progress: null, failure: null, documentId: null, format: null, sizeBytes: null, steps: [], finishedAt: null })
      expect(await attempt.validate()).toBe(true)
    })

    test('requires its download, number, folder, name, configuration and start', async () => {
      const attempt = new Attempt()

      expect(await attempt.validate()).toBe(false)
      expect(brokenRules(attempt)).toEqual([
        { field: 'downloadId', rule: 'required' },
        { field: 'number', rule: 'required' },
        { field: 'folderPath', rule: 'required' },
        { field: 'documentName', rule: 'required' },
        { field: 'configuration', rule: 'required' },
        { field: 'startedAt', rule: 'required' }
      ])
    })

    test('refuses a state that is not one of its own', async () => {
      const attempt = new Attempt({ ...validValues, state: 'running' })

      expect(await attempt.validate()).toBe(false)
      expect(brokenRules(attempt)).toEqual([{ field: 'state', rule: 'in' }])
    })
  })

  describe('.begin', () => {
    test('saves attempt n of a download, queued, to its folder and under its name', async () => {
      const download = new Download({ link: LINK, name: NAME, folderPath: '/Reading list', requestedAt: '2026-12-08T10:00:00.000Z' })
      await download.save()

      const attempt = await Attempt.begin({ download, number: 3, now: at('2026-12-08T10:00:00.000Z') })

      expect(await Attempt.find(attempt.id)).toMatchObject({ downloadId: download.id, number: 3, state: 'queued', folderPath: '/Reading list', documentName: NAME, startedAt: '2026-12-08T10:00:00.000Z' })
    })
  })

  describe('#recordJob', () => {
    test.each([
      [{ status: 'pending' }, 'queued'],
      [{ status: 'running', lane: 'fetch' }, 'reading'],
      [{ status: 'running', lane: 'send' }, 'sending'],
      [{ status: 'paused' }, 'paused'],
      [{ status: 'cancelled' }, 'cancelled'],
      [{ status: 'succeeded', lane: 'send' }, 'onYourRemarkable']
    ])('records a job %o as %s, on itself and on its download', async (jobValues, state) => {
      const { download, attempt } = await startedDownload()
      const job = await savedJob(jobValues)

      expect(await attempt.recordJob(job)).toBe(true)

      expect(await Attempt.find(attempt.id)).toMatchObject({ state, jobId: job.id })
      expect((await Download.find(download.id)).state).toBe(state)
    })

    test('records a failed job as failed, with its failure', async () => {
      const { download, attempt } = await startedDownload()
      const job = await savedJob()
      await job.fail(new JobFailure({ stage: 'fetch', reason: 'NOT_FOUND', retryable: false, transient: false, retries: 0, details: {} }))

      await attempt.recordJob(job)

      expect(await Attempt.find(attempt.id)).toMatchObject({ state: 'failed', failure: { stage: 'fetch', reason: 'NOT_FOUND', retryable: false } })
      expect((await Download.find(download.id)).state).toBe('failed')
    })

    test('records when it finished, once finished', async () => {
      const { attempt } = await startedDownload()

      await attempt.recordJob(await savedJob({ status: 'running' }), { now: at('2026-12-08T10:01:00.000Z') })
      expect((await Attempt.find(attempt.id)).finishedAt).toBeNull()

      await attempt.recordJob(await savedJob({ status: 'cancelled' }), { now: at('2026-12-08T10:02:00.000Z') })
      expect((await Attempt.find(attempt.id)).finishedAt).toBe('2026-12-08T10:02:00.000Z')
    })

    test('opens a step when the job enters a stage and closes it when it leaves, through a retry', async () => {
      const { attempt } = await startedDownload()
      const job = await savedJob()
      const record = async (status, step, time) => {
        job.status = status
        job.step = step
        await job.save()
        await attempt.recordJob(job, { now: at(`2026-12-08T10:00:0${time}.000Z`) })
      }

      await record('running', 'running:fetch', 1)
      await record('running', 'retrying:fetch', 2)
      await record('running', 'running:fetch', 3)
      await record('running', 'running:parse', 4)
      await job.moveTo('send', { input: {} })
      await record('pending', null, 5)
      await record('running', 'running:send', 6)

      expect((await Attempt.find(attempt.id)).steps).toEqual([
        { stage: 'fetch', state: 'reading', startedAt: '2026-12-08T10:00:01.000Z', endedAt: '2026-12-08T10:00:04.000Z', detail: null, percent: null },
        { stage: 'parse', state: 'reading', startedAt: '2026-12-08T10:00:04.000Z', endedAt: '2026-12-08T10:00:05.000Z', detail: null, percent: null },
        { stage: 'send', state: 'sending', startedAt: '2026-12-08T10:00:06.000Z', endedAt: null, detail: null, percent: null }
      ])
    })

    test('closes the step it failed in as failed, with the failure’s reason', async () => {
      const { attempt } = await startedDownload()
      const job = await savedJob({ status: 'running', step: 'running:fetch' })
      await attempt.recordJob(job)

      await job.fail(new JobFailure({ stage: 'fetch', reason: 'NOT_FOUND', retryable: false, transient: false, retries: 0, details: {} }))
      await job.recordStep('failed')
      await attempt.recordJob(job, { now: at('2026-12-08T10:01:00.000Z') })

      expect((await Attempt.find(attempt.id)).steps).toEqual([
        expect.objectContaining({ stage: 'fetch', state: 'failed', endedAt: '2026-12-08T10:01:00.000Z', detail: 'NOT_FOUND' })
      ])
    })

    test('closes the step it paused in as paused, and opens a new one when it comes back', async () => {
      const { attempt } = await startedDownload()
      const job = await savedJob({ status: 'running', step: 'running:fetch' })
      await attempt.recordJob(job)
      await job.pause()
      await attempt.recordJob(job)

      await job.start()
      await attempt.recordJob(job)

      expect((await Attempt.find(attempt.id)).steps.map(({ stage, state, endedAt }) => ({ stage, state, ended: endedAt !== null }))).toEqual([
        { stage: 'fetch', state: 'paused', ended: true },
        { stage: 'fetch', state: 'reading', ended: false }
      ])
    })

    test('refuses a running job in a lane it has no state for, and records nothing', async () => {
      const { download, attempt } = await startedDownload()

      expect(await attempt.recordJob(await savedJob({ status: 'running', lane: 'convert' }))).toBe(false)
      expect(brokenRules(attempt)).toEqual([{ field: 'state', rule: 'required' }])
      expect((await Attempt.find(attempt.id)).state).toBe('queued')
      expect((await Download.find(download.id)).state).toBe('queued')
    })

    test('refuses once it is finished, and records nothing', async () => {
      const attempt = await attemptIn('interrupted')

      const error = await rejectionOf(attempt.recordJob(await savedJob({ status: 'running' })))

      expect(error).toBeInstanceOf(DownloadStateError)
      expect((await Attempt.find(attempt.id)).state).toBe('interrupted')
    })
  })

  describe('#pause', () => {
    test('pauses it where it is: the step it is in closes as paused, and its progress stays', async () => {
      const { download, attempt } = await readingDownload()

      expect(await attempt.pause({ now: at('2026-12-08T10:02:00.000Z') })).toBe(true)

      const paused = await Attempt.find(attempt.id)
      expect(paused).toMatchObject({ state: 'paused', progress: { done: 1, total: 4 }, finishedAt: null })
      expect(paused.steps).toEqual([expect.objectContaining({ stage: 'fetch', state: 'paused', endedAt: '2026-12-08T10:02:00.000Z', percent: 25 })])
      expect((await Download.find(download.id)).state).toBe('paused')
    })

    test('pauses a queued one', async () => {
      const { attempt } = await startedDownload()

      await attempt.pause()

      expect((await Attempt.find(attempt.id)).state).toBe('paused')
    })

    test.each(['sending', 'paused', 'onYourRemarkable'])('refuses when %s, and saves nothing (UC9)', async (state) => {
      const attempt = await attemptIn(state)

      expect(await rejectionOf(attempt.pause())).toBeInstanceOf(DownloadStateError)
      expect((await Attempt.find(attempt.id)).state).toBe(state)
    })
  })

  describe('#cancel', () => {
    test('cancels it: finished, the step it is in closing as cancelled', async () => {
      const { download, attempt } = await readingDownload()

      expect(await attempt.cancel({ now: at('2026-12-08T10:02:00.000Z') })).toBe(true)

      const cancelled = await Attempt.find(attempt.id)
      expect(cancelled).toMatchObject({ state: 'cancelled', finishedAt: '2026-12-08T10:02:00.000Z' })
      expect(cancelled.steps.at(-1)).toMatchObject({ state: 'cancelled', endedAt: '2026-12-08T10:02:00.000Z' })
      expect((await Download.find(download.id)).state).toBe('cancelled')
    })

    test.each(['queued', 'paused'])('cancels one %s', async (state) => {
      const attempt = await attemptIn(state)

      await attempt.cancel()

      expect((await Attempt.find(attempt.id)).state).toBe('cancelled')
    })

    test.each(['sending', 'failed', 'onYourRemarkable'])('refuses when %s, and saves nothing (UC11)', async (state) => {
      const attempt = await attemptIn(state)

      expect(await rejectionOf(attempt.cancel())).toBeInstanceOf(DownloadStateError)
      expect((await Attempt.find(attempt.id)).state).toBe(state)
    })
  })

  describe('#resume', () => {
    test('queues a paused one again, its steps and progress as they were (UC10)', async () => {
      const { download, attempt } = await readingDownload()
      await attempt.pause()

      expect(await attempt.resume()).toBe(true)

      const resumed = await Attempt.find(attempt.id)
      expect(resumed).toMatchObject({ state: 'queued', progress: { done: 1, total: 4 } })
      expect(resumed.steps.map(({ state }) => state)).toEqual(['paused'])
      expect((await Download.find(download.id)).state).toBe('queued')
    })

    test.each(['reading', 'interrupted', 'cancelled'])('refuses when %s, and saves nothing', async (state) => {
      const attempt = await attemptIn(state)

      expect(await rejectionOf(attempt.resume())).toBeInstanceOf(DownloadStateError)
      expect((await Attempt.find(attempt.id)).state).toBe(state)
    })
  })

  describe('#recordProgress', () => {
    test('saves how many bytes are done of the total', async () => {
      const { attempt } = await startedDownload()

      await attempt.recordProgress({ done: 5_242_880, total: 10_485_760 })

      expect((await Attempt.find(attempt.id)).progress).toEqual({ done: 5_242_880, total: 10_485_760 })
    })

    test('sets how much of the open step is done', async () => {
      const { attempt } = await startedDownload()
      await attempt.recordJob(await savedJob({ status: 'running', step: 'running:fetch' }))

      await attempt.recordProgress({ done: 1, total: 3 })

      expect((await Attempt.find(attempt.id)).steps[0].percent).toBe(33)
    })

    test('keeps the state another instance recorded meanwhile', async () => {
      const { attempt } = await startedDownload()
      const sameAttempt = await Attempt.find(attempt.id)
      await sameAttempt.recordJob(await savedJob({ status: 'running' }))

      await attempt.recordProgress({ done: 1, total: 2 })

      expect((await Attempt.find(attempt.id)).state).toBe('reading')
    })

    test('refuses once it is finished, naming neither the link nor the name (SE-5)', async () => {
      const attempt = await attemptIn('onYourRemarkable')

      const error = await rejectionOf(attempt.recordProgress({ done: 1, total: 2 }))

      expect(error).toBeInstanceOf(DownloadStateError)
      expect(error.message).not.toContain(LINK)
      expect(error.message).not.toContain(NAME)
    })
  })

  describe('#recordDocument', () => {
    test('saves its format and size, then its reMarkable document, keeping what it is not given', async () => {
      const { attempt } = await startedDownload()

      await attempt.recordDocument({ format: 'pdf', sizeBytes: 10_485_760 })
      await attempt.recordDocument({ documentId: 'document-fixture' })

      expect(await Attempt.find(attempt.id)).toMatchObject({ format: 'pdf', sizeBytes: 10_485_760, documentId: 'document-fixture' })
    })

    test('refuses once it is finished', async () => {
      const attempt = await attemptIn('failed')

      expect(await rejectionOf(attempt.recordDocument({ format: 'pdf' }))).toBeInstanceOf(DownloadStateError)
    })
  })

  describe('#finished', () => {
    test.each([
      ['queued', false], ['reading', false], ['sending', false], ['paused', false],
      ['cancelled', true], ['interrupted', true], ['failed', true], ['onYourRemarkable', true]
    ])('is %s → %s', async (state, finished) => {
      expect((await attemptIn(state)).finished).toBe(finished)
    })
  })

  describe('#retryable', () => {
    test.each([
      ['cancelled', null, true],
      ['interrupted', null, true],
      ['failed', { reason: 'NETWORK', retryable: true }, true],
      ['failed', { reason: 'TOO_LARGE', retryable: false }, false],
      ['onYourRemarkable', null, false],
      ['sending', null, false]
    ])('is %s with the failure %o → %s', async (state, failure, retryable) => {
      const attempt = await attemptIn(state)
      attempt.failure = failure

      expect(attempt.retryable).toBe(retryable)
    })
  })
})
