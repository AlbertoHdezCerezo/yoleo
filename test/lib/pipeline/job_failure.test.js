import { BaseStage, StageFailure } from '../../../src/lib/pipeline/index.js'
import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'

class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.fails('TOO_LARGE', { retryable: true })
  }
}

describe('JobFailure', () => {
  describe('constructor', () => {
    test('keeps the stage, the reason, whether a retry may help and the details', () => {
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size: 12 } })

      expect(failure).toMatchObject({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size: 12 } })
    })

    test('is frozen, with a frozen copy of the details', () => {
      const details = { size: 12 }
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details })
      details.size = 13

      expect(Object.isFrozen(failure)).toBe(true)
      expect(Object.isFrozen(failure.details)).toBe(true)
      expect(failure.details).toEqual({ size: 12 })
    })
  })

  describe('.fromError', () => {
    test('keeps the declared reason, whether a retry may help and the details of a StageFailure', () => {
      const stageFailure = new CheckStage().failure('TOO_LARGE', { size: 12, limit: 10 })

      const failure = JobFailure.fromError('check', stageFailure)

      expect(stageFailure).toBeInstanceOf(StageFailure)
      expect(failure).toBeInstanceOf(JobFailure)
      expect(failure).toMatchObject({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size: 12, limit: 10 } })
    })

    test("gives anything else the reason INTERNAL, not retryable, with only the error's name", () => {
      const failure = JobFailure.fromError('check', new TypeError('could not read https://example.com/private.pdf'))

      expect(failure).toBeInstanceOf(JobFailure)
      expect(failure).toMatchObject({ stage: 'check', reason: 'INTERNAL', retryable: false, details: { error: 'TypeError' } })
    })

    test.each([['a string', 'oops'], ['null', null]])('gives %s thrown the reason INTERNAL, with no name', (_, thrown) => {
      expect(JobFailure.fromError('check', thrown)).toMatchObject({ reason: 'INTERNAL', retryable: false, details: { error: null } })
    })
  })
})
