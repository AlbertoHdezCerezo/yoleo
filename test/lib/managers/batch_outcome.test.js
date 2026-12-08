import { BatchFailure, BatchOutcome } from '../../../src/lib/managers/index.js'

describe('BatchFailure', () => {
  describe('constructor', () => {
    test('holds the id and the reason, and cannot change', () => {
      const failure = new BatchFailure({ id: 'c1', reason: 'NOT_FOUND' })

      expect(failure).toMatchObject({ id: 'c1', reason: 'NOT_FOUND' })
      expect(Object.isFrozen(failure)).toBe(true)
    })
  })
})

describe('BatchOutcome', () => {
  describe('constructor', () => {
    test('holds what succeeded and what failed, and cannot change', () => {
      const failure = new BatchFailure({ id: 'c2', reason: 'NOT_FOUND' })
      const outcome = new BatchOutcome({ succeeded: ['c1'], failed: [failure] })

      expect(outcome).toMatchObject({ succeeded: ['c1'], failed: [failure] })
      expect(Object.isFrozen(outcome)).toBe(true)
    })
  })
})
