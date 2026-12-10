import { IDBFactory } from 'fake-indexeddb'

import { Job } from '../../../src/app/models/job.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { Database } from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/private-notes.pdf'

const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const validValues = { type: 'download', lane: 'fetch', input: { link: LINK }, queuedAt: '2026-12-06T10:00:00.000Z' }

async function savedJob (values = {}) {
  const job = new Job({ ...validValues, ...values })
  await job.save()
  return job
}

describe('Job', () => {
  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['jobs'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
  })

  describe('constructor', () => {
    test('starts pending, with the default priority, no step, an empty failure and nowhere to resume', async () => {
      const job = new Job(validValues)

      expect(job).toMatchObject({ status: 'pending', priority: 0, step: null, failure: {}, resumeFrom: null, resumeMidStage: false })
      expect(await job.validate()).toBe(true)
    })

    test('requires the type, the lane and when it was queued', async () => {
      const job = new Job()

      expect(await job.validate()).toBe(false)
      expect(brokenRules(job)).toEqual(expect.arrayContaining([
        { field: 'type', rule: 'required' },
        { field: 'lane', rule: 'required' },
        { field: 'queuedAt', rule: 'required' }
      ]))
    })

    test('refuses a status that is not one of its own', async () => {
      const job = new Job({ ...validValues, status: 'waiting' })

      expect(await job.validate()).toBe(false)
      expect(brokenRules(job)).toEqual([{ field: 'status', rule: 'in' }])
    })
  })

  describe('.findByStatus', () => {
    test('finds every stored job with that status, and only those', async () => {
      const pending = await savedJob()
      const otherPending = await savedJob({ lane: 'send' })
      await savedJob({ status: 'running' })

      const found = await Job.findByStatus('pending')

      expect(found.map(job => job.id).sort()).toEqual([pending.id, otherPending.id].sort())
      found.forEach(job => expect(job).toBeInstanceOf(Job))
    })

    test('finds nothing when no job has that status', async () => {
      await savedJob()

      expect(await Job.findByStatus('failed')).toEqual([])
    })
  })

  describe('#start', () => {
    test('saves it as running', async () => {
      const job = await savedJob()

      expect(await job.start()).toBe(true)
      expect((await Job.find(job.id)).status).toBe('running')
    })
  })

  describe('#recordStep', () => {
    test("saves the pipeline's last status", async () => {
      const job = await savedJob({ status: 'running' })

      await job.recordStep('running:fetch')

      expect((await Job.find(job.id)).step).toBe('running:fetch')
    })
  })

  describe('#moveTo', () => {
    test('saves it pending in the next lane, from its start, with the input handed on and no step', async () => {
      const job = await savedJob({ status: 'running', step: 'succeeded', resumeFrom: 'fetch', resumeMidStage: true })

      await job.moveTo('send', { input: { link: LINK, format: 'pdf' } })

      expect((await Job.find(job.id))).toMatchObject({ lane: 'send', status: 'pending', step: null, input: { link: LINK, format: 'pdf' }, resumeFrom: null, resumeMidStage: false })
    })
  })

  describe('#pause', () => {
    test('saves it paused, with where to resume and what that stage receives', async () => {
      const job = await savedJob({ status: 'running' })

      expect(await job.pause({ input: { link: LINK, bytes: 10 }, resumeFrom: 'fetch', resumeMidStage: true })).toBe(true)

      expect(await Job.find(job.id)).toMatchObject({ status: 'paused', lane: 'fetch', input: { link: LINK, bytes: 10 }, resumeFrom: 'fetch', resumeMidStage: true })
    })

    test('keeps its input and where to resume when given none', async () => {
      const job = await savedJob({ resumeFrom: 'fetch', resumeMidStage: true })

      await job.pause()

      expect(await Job.find(job.id)).toMatchObject({ status: 'paused', input: { link: LINK }, resumeFrom: 'fetch', resumeMidStage: true })
    })
  })

  describe('#resume', () => {
    test('saves it pending again, in its place, keeping where to resume', async () => {
      const job = await savedJob({ status: 'paused', priority: 2, resumeFrom: 'fetch', resumeMidStage: true })

      await job.resume()

      expect(await Job.find(job.id)).toMatchObject({ status: 'pending', priority: 2, queuedAt: validValues.queuedAt, resumeFrom: 'fetch', resumeMidStage: true })
    })
  })

  describe('#cancel', () => {
    test('saves it as cancelled', async () => {
      const job = await savedJob({ status: 'paused' })

      await job.cancel()

      expect((await Job.find(job.id)).status).toBe('cancelled')
    })
  })

  describe('#succeed', () => {
    test('saves it as succeeded, with what its last lane handed on', async () => {
      const job = await savedJob({ status: 'running' })

      await job.succeed({ output: { documentId: 'document-fixture' } })

      expect(await Job.find(job.id)).toMatchObject({ status: 'succeeded', output: { documentId: 'document-fixture' } })
    })
  })

  describe('#fail', () => {
    test('saves it as failed, with the failure as plain data', async () => {
      const job = await savedJob({ status: 'running' })
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size: 12, limit: 10 } })

      expect(await job.fail(failure)).toBe(true)

      const stored = await Job.find(job.id)
      expect(stored.status).toBe('failed')
      expect(stored.failure).toEqual({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size: 12, limit: 10 } })
    })
  })
})
