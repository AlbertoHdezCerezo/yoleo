import { AttemptProgress, PROGRESS_INTERVAL_MS } from '../../../src/app/downloads/attempt_progress.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { RecordNotFoundError } from '../../../src/lib/storage/index.js'
import { savedAttempt, useVault } from '../../support/models/attempts.js'

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

/** Resolves once `condition()` holds, letting the event loop turn in between: the logger writes on its own time. */
async function eventually (condition, turns = 100) {
  if (await condition()) return
  if (turns === 0) throw new Error('the condition never held')

  await queuedTasksRun()
  return eventually(condition, turns - 1)
}

describe('AttemptProgress', () => {
  let attempt, clock

  // A progress on the attempt whose clock reads `clock`.
  const progressOn = () => new AttemptProgress({ attempt, stage: 'fetch', now: () => clock })
  const recorded = async () => (await Attempt.find(attempt.id)).progress

  beforeEach(async () => {
    await useVault()
    attempt = await savedAttempt()
    clock = 1_000_000
  })

  describe('.of', () => {
    test('writes onto the attempt with that id', async () => {
      const progress = await AttemptProgress.of(attempt.id, { stage: 'fetch' })

      progress.report({ done: 4, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 4, total: 16 })
    })

    test('rejects with RecordNotFoundError when the attempt is gone', async () => {
      await expect(AttemptProgress.of('attempt-gone', { stage: 'fetch' })).rejects.toBeInstanceOf(RecordNotFoundError)
    })
  })

  describe('#report', () => {
    test('writes the first progress at once', async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 4, total: 16 })
    })

    test(`skips a progress less than ${PROGRESS_INTERVAL_MS} ms after the last one written`, async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      clock += PROGRESS_INTERVAL_MS - 1
      progress.report({ done: 8, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 4, total: 16 })
    })

    test(`writes a progress ${PROGRESS_INTERVAL_MS} ms after the last one written`, async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      clock += PROGRESS_INTERVAL_MS
      progress.report({ done: 8, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 8, total: 16 })
    })

    test('always writes the progress that completes the stage', async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      progress.report({ done: 16, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 16, total: 16 })
    })

    test('writes a progress whose total the site does not say', async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: null })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 4, total: null })
    })

    test('logs a write that fails on the attempt at warning level, with the stage, and the stage goes on', async () => {
      attempt.state = 'cancelled'
      await attempt.save()
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      await progress.settled()

      await eventually(async () => (await attempt.logs()).length > 0)
      expect(await attempt.logs()).toEqual([expect.objectContaining({ level: 'warn', context: expect.objectContaining({ stage: 'fetch' }) })])
      expect(await recorded()).toBeNull()
    })
  })

  describe('#settled', () => {
    test('resolves once every write asked for has ended, in the order asked', async () => {
      const progress = progressOn()

      progress.report({ done: 4, total: 16 })
      clock += PROGRESS_INTERVAL_MS
      progress.report({ done: 8, total: 16 })
      progress.report({ done: 16, total: 16 })
      await progress.settled()

      expect(await recorded()).toEqual({ done: 16, total: 16 })
    })
  })
})
