import { JobQueued } from '../../../../src/app/events/jobs/job_queued.js'

describe('JobQueued', () => {
  describe('constructor', () => {
    test("is named 'jobs.queued', and carries nothing", () => {
      const event = new JobQueued({}, { sender: 'popup' })

      expect(JobQueued.definition.name).toBe('jobs.queued')
      expect(event.validate()).toBe(true)
      expect(event.toMessage().payload).toEqual({})
    })
  })
})
