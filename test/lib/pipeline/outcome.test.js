import { JobFailure } from '../../../src/lib/pipeline/job_failure.js'
import { Outcome } from '../../../src/lib/pipeline/outcome.js'

describe('Outcome', () => {
  describe('constructor', () => {
    test('keeps a success with a frozen copy of its output', () => {
      const output = { format: 'pdf' }
      const outcome = new Outcome({ status: 'succeeded', failure: null, output })
      output.format = 'epub'

      expect(outcome).toMatchObject({ status: 'succeeded', failure: null, output: { format: 'pdf' } })
      expect(Object.isFrozen(outcome)).toBe(true)
      expect(Object.isFrozen(outcome.output)).toBe(true)
    })

    test('keeps a failure, with no output', () => {
      const failure = new JobFailure({ stage: 'check', reason: 'TOO_LARGE', retryable: true, details: {} })
      const outcome = new Outcome({ status: 'failed', failure, output: null })

      expect(outcome.failure).toBe(failure)
      expect(outcome.output).toBeNull()
    })
  })
})
