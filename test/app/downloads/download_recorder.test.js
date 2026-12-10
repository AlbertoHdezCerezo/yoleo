import { IDBFactory } from 'fake-indexeddb'

import { DownloadRecorder, PROGRESS_INTERVAL_MS } from '../../../src/app/downloads/download_recorder.js'
import { DownloadChanged } from '../../../src/app/events/downloads/download_changed.js'
import { Account } from '../../../src/app/models/account.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { Download } from '../../../src/app/models/download.js'
import { Job } from '../../../src/app/models/job.js'
import { DATABASE_STORES } from '../../../src/app/models/database_schema.js'
import { Log, Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { JobProgress } from '../../../src/lib/pipeline/job_progress.js'
import { Database } from '../../../src/lib/storage/index.js'
import { HeldFile } from '../../../src/lib/transfer/index.js'
import { FakeBroadcaster } from '../../support/messaging/fake_broadcaster.js'

const NAME = 'report-fixture'
const LINK = `https://site.example/private/${NAME}.pdf`

/** A clock the spec moves, in milliseconds. */
class FakeClock {
  ms = 0

  now = () => this.ms
}

/** @returns {Promise<{ download: Download, attempt: Attempt, job: Job }>} a download, its attempt, and its job pending in the fetch lane */
async function aQueuedDownload () {
  await Account.connect({ cloudAccountId: 'auth0|reader-fixture' })
  const download = await Download.start({ link: LINK })
  const attempt = await download.latestAttempt()
  const job = new Job({ type: 'download', lane: 'fetch', input: { attemptId: attempt.id, link: LINK, name: NAME }, queuedAt: attempt.startedAt })
  await job.save()
  return { download, attempt, job }
}

const progressOf = (done, total) => new JobProgress({ jobId: 'any', stage: 'fetch', fraction: done / total, done, total })

describe('DownloadRecorder', () => {
  let broadcaster, clock, store, recorder

  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
    broadcaster = new FakeBroadcaster()
    clock = new FakeClock()
    store = new MemoryLogStore()
    recorder = new DownloadRecorder({ broadcaster, logger: new Logger({ store }), now: clock.now })
  })

  describe('#recordJob', () => {
    test("records the job's state and step on its attempt and its download, and publishes DownloadChanged with both", async () => {
      const { download, attempt, job } = await aQueuedDownload()
      await job.start()
      await job.recordStep('running:fetch')

      await recorder.recordJob(job)

      const recorded = await Attempt.find(attempt.id)
      expect(recorded).toMatchObject({ state: 'reading', jobId: job.id, steps: [expect.objectContaining({ stage: 'fetch', state: 'reading' })] })
      expect(await Download.find(download.id)).toMatchObject({ state: 'reading' })
      expect(broadcaster.published).toEqual([expect.any(DownloadChanged)])
      expect(broadcaster.published[0]).toMatchObject({ download: { id: download.id, state: 'reading' }, attempt: { id: attempt.id, state: 'reading' } })
    })

    test('records each change in turn, even when heard at once', async () => {
      const { attempt, job } = await aQueuedDownload()
      await job.start()

      await Promise.all(['running:fetch', 'running:parse'].map(step => recorder.recordJob(new Job({ ...job.toObject(), step }))))

      expect((await Attempt.find(attempt.id)).steps.map(step => [step.stage, step.endedAt === null])).toEqual([['fetch', false], ['parse', true]])
      expect(broadcaster.published).toHaveLength(2)
    })

    test("records the document's format and size once read, and its reMarkable document once sent (DL-13)", async () => {
      const { attempt, job } = await aQueuedDownload()
      const read = { ...job.input, file: new HeldFile({ jobId: job.id, size: 2048, type: 'application/pdf' }), format: 'pdf' }
      await job.moveTo('send', { input: read })

      await recorder.recordJob(job)
      expect(await Attempt.find(attempt.id)).toMatchObject({ format: 'pdf', sizeBytes: 2048, documentId: null, state: 'queued' })

      await job.succeed({ output: { ...read, documentId: 'document-fixture' } })
      await recorder.recordJob(job)
      expect(await Attempt.find(attempt.id)).toMatchObject({ format: 'pdf', sizeBytes: 2048, documentId: 'document-fixture', state: 'onYourRemarkable' })
    })

    test("records the job's failure", async () => {
      const { attempt, job } = await aQueuedDownload()
      await job.fail(new JobFailure({ stage: 'fetch', reason: 'NOT_FOUND', retryable: false, details: { status: 404 } }))

      await recorder.recordJob(job)

      expect(await Attempt.find(attempt.id)).toMatchObject({ state: 'failed', failure: expect.objectContaining({ reason: 'NOT_FOUND' }) })
    })

    test('ignores a job of another type', async () => {
      const { attempt, job } = await aQueuedDownload()
      const other = new Job({ ...job.toObject(), type: 'other', status: 'running' })

      await recorder.recordJob(other)

      expect(await Attempt.find(attempt.id)).toMatchObject({ state: 'queued', jobId: null })
      expect(broadcaster.published).toEqual([])
    })
  })

  describe('#recordProgress', () => {
    test("records the stage's progress on the attempt, and publishes DownloadChanged", async () => {
      const { attempt, job } = await aQueuedDownload()
      await job.start()
      await job.recordStep('running:fetch')
      await recorder.recordJob(job)

      await recorder.recordProgress(job, progressOf(512, 2048))

      expect(await Attempt.find(attempt.id)).toMatchObject({ progress: { done: 512, total: 2048 }, steps: [expect.objectContaining({ percent: 25 })] })
      expect(broadcaster.published.at(-1)).toMatchObject({ attempt: { progress: { done: 512, total: 2048 } } })
    })

    test(`records it at most every ${PROGRESS_INTERVAL_MS} ms, but always the progress that completes the stage`, async () => {
      const { attempt, job } = await aQueuedDownload()
      await job.start()
      const recordedAt = async (ms, done) => {
        clock.ms = ms
        await recorder.recordProgress(job, progressOf(done, 2048))
        return (await Attempt.find(attempt.id)).progress.done
      }

      expect(await recordedAt(0, 100)).toBe(100)
      expect(await recordedAt(PROGRESS_INTERVAL_MS - 1, 200)).toBe(100)
      expect(await recordedAt(PROGRESS_INTERVAL_MS, 300)).toBe(300)
      expect(await recordedAt(PROGRESS_INTERVAL_MS + 1, 2048)).toBe(2048)
      expect(broadcaster.published).toHaveLength(3)
    })

    test("records a progress with no total when the site does not say the file's size", async () => {
      const { attempt, job } = await aQueuedDownload()
      await job.start()

      await recorder.recordProgress(job, new JobProgress({ jobId: job.id, stage: 'fetch', fraction: 0, done: 100 }))

      expect(await Attempt.find(attempt.id)).toMatchObject({ progress: { done: 100, total: null } })
    })

    test('ignores a job of another type', async () => {
      const { attempt, job } = await aQueuedDownload()

      await recorder.recordProgress(new Job({ ...job.toObject(), type: 'other' }), progressOf(100, 2048))

      expect(await Attempt.find(attempt.id)).toMatchObject({ progress: null })
      expect(broadcaster.published).toEqual([])
    })
  })

  describe('#recordLog', () => {
    const aLine = (jobId, stage = 'fetch') => new Log({ level: 'info', content: 'fetch: started', context: { context: 'background', jobId, lane: 'fetch', stage }, at: '2026-12-08T10:00:00.000Z' })

    test("writes a line the job logged as one of its attempt's logs, with the attempt's number and the stage", async () => {
      const { attempt, job } = await aQueuedDownload()

      await recorder.recordLog(aLine(job.id))

      expect(await (await Attempt.find(attempt.id)).logs()).toEqual([
        expect.objectContaining({ level: 'info', content: 'fetch: started', context: { attempt: attempt.number, stage: 'fetch' } })
      ])
    })

    test('ignores a line of a job of another type', async () => {
      const { attempt, job } = await aQueuedDownload()
      const other = new Job({ ...job.toObject(), id: undefined, type: 'other' })
      await other.save()

      await recorder.recordLog(aLine(other.id))

      expect(await (await Attempt.find(attempt.id)).logs()).toEqual([])
    })

    test("reports a line it cannot record to its own logger, by the error's kind, and does not reject", async () => {
      await recorder.recordLog(aLine('no-such-job'))

      expect(store.list()).toEqual([expect.objectContaining({ level: 'error', context: { jobId: 'no-such-job' } })])
      expect(store.list()[0].content).not.toContain(LINK)
    })
  })
})
