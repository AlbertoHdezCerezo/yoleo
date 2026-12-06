import { RunningJob } from '../../../src/app/workers/running_job.js'
import { Cancel, Pause } from '../../../src/lib/pipeline/index.js'

describe('RunningJob', () => {
  describe('constructor', () => {
    test('starts with no step, no interruption and its signal not aborted', () => {
      const running = new RunningJob()

      expect(running.step).toBeNull()
      expect(running.interruption).toBeNull()
      expect(running.signal.aborted).toBe(false)
    })
  })

  describe('#record', () => {
    test('keeps the last status its pipeline reported', () => {
      const running = new RunningJob()

      running.record('running:fetch')
      running.record('running:check')

      expect(running.step).toBe('running:check')
    })
  })

  describe('#interrupt', () => {
    test('aborts its signal with the interruption', () => {
      const running = new RunningJob()
      const pause = new Pause()

      running.interrupt(pause)

      expect(running.signal.aborted).toBe(true)
      expect(running.signal.reason).toBe(pause)
      expect(running.interruption).toBe(pause)
    })

    test('keeps the first interruption', () => {
      const running = new RunningJob()
      const pause = new Pause()

      running.interrupt(pause)
      running.interrupt(new Cancel())

      expect(running.interruption).toBe(pause)
    })
  })

  describe('#free', () => {
    test('resolves freed', async () => {
      const running = new RunningJob()

      running.free()

      await expect(running.freed).resolves.toBeUndefined()
    })
  })
})
