import { BaseStage, StageFailure } from '../../../src/lib/pipeline/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'

class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.fails('TOO_LARGE', { retryable: true })
    this.fails('STORAGE_BUSY', { retryable: true, transient: true })
  }
}

describe('JobFailure', () => {
  describe('constructor', () => {
    test('keeps the stage, the reason, whether a retry may help, whether it is transient, the retries and the details', () => {
      const failure = new JobFailure({ stage: 'check', reason: 'STORAGE_BUSY', retryable: true, transient: true, retries: 3, details: { size: 12 } })

      expect(failure).toEqual({ stage: 'check', reason: 'STORAGE_BUSY', retryable: true, transient: true, retries: 3, details: { size: 12 } })
    })

    test('is frozen, with a frozen copy of the details', () => {
      const details = { size: 12 }
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details })
      details.size = 13

      expect(Object.isFrozen(failure)).toBe(true)
      expect(Object.isFrozen(failure.details)).toBe(true)
      expect(failure.details).toEqual({ size: 12 })
    })
  })

  describe('.fromError', () => {
    test('keeps the declared reason, whether a retry may help, whether it is transient and the details of a StageFailure', () => {
      const stageFailure = new CheckStage().failure('TOO_LARGE', { size: 12, limit: 10 })

      const failure = JobFailure.fromError('check', stageFailure, 0)

      expect(stageFailure).toBeInstanceOf(StageFailure)
      expect(failure).toBeInstanceOf(JobFailure)
      expect(failure).toEqual({ stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: { size: 12, limit: 10 } })
    })

    test('keeps a transient reason, with the retries made before it', () => {
      const failure = JobFailure.fromError('check', new CheckStage().failure('STORAGE_BUSY'), 3)

      expect(failure).toMatchObject({ reason: 'STORAGE_BUSY', transient: true, retries: 3 })
    })

    test("gives anything else the reason INTERNAL, neither retryable nor transient, with only the error's name", () => {
      const failure = JobFailure.fromError('check', new TypeError('could not read https://example.com/private.pdf'), 0)

      expect(failure).toBeInstanceOf(JobFailure)
      expect(failure).toEqual({ stage: 'check', reason: 'INTERNAL', retryable: false, transient: false, retries: 0, details: { error: 'TypeError' } })
    })

    test.each([['a string', 'oops'], ['null', null]])('gives %s thrown the reason INTERNAL, with no name', (_, thrown) => {
      expect(JobFailure.fromError('check', thrown, 0)).toMatchObject({ reason: 'INTERNAL', retryable: false, transient: false, details: { error: null } })
    })
  })
})
