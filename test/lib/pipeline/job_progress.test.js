import { JobProgress } from '../../../src/lib/pipeline/job_progress.js'

describe('JobProgress', () => {
  describe('constructor', () => {
    test('keeps the job id, the stage, the fraction and the counts, frozen', () => {
      const progress = new JobProgress({ jobId: 'attempt-1', stage: 'fetch', fraction: 0.5, done: 5, total: 10 })

      expect(progress).toMatchObject({ jobId: 'attempt-1', stage: 'fetch', fraction: 0.5, done: 5, total: 10 })
      expect(Object.isFrozen(progress)).toBe(true)
    })

    test('leaves the counts undefined when the stage counts nothing', () => {
      const progress = new JobProgress({ jobId: 'attempt-1', stage: 'fetch', fraction: 0.5 })

      expect(progress.done).toBeUndefined()
      expect(progress.total).toBeUndefined()
    })
  })
})
