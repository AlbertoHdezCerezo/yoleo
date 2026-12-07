import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { StatusChange } from '../../../src/lib/pipeline/status_change.js'

describe('StatusChange', () => {
  describe('constructor', () => {
    test('keeps the job id, the status, the label, the time, the retry and the failure, frozen', () => {
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: {} })
      const change = new StatusChange({ jobId: 'attempt-1', status: 'failed', label: 'Checking the document', at: '2026-12-05T10:00:00.000Z', retry: 0, failure })

      expect(change).toMatchObject({ jobId: 'attempt-1', status: 'failed', label: 'Checking the document', at: '2026-12-05T10:00:00.000Z', retry: 0 })
      expect(change.failure).toBe(failure)
      expect(Object.isFrozen(change)).toBe(true)
    })
  })
})
