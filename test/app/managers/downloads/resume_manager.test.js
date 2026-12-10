import { Download } from '../../../../src/app/models/download.js'
import { ResumeManager } from '../../../../src/app/managers/downloads/resume_manager.js'
import { closeSampleVault, openSampleVault, UNKNOWN } from './sample_vault.js'

afterEach(closeSampleVault)

describe('ResumeManager', () => {
  describe('.call', () => {
    test('queues a paused download again, and starts an interrupted one again as a new attempt (UC10)', async () => {
      const { context, ids, changed } = await openSampleVault()

      const resumed = await ResumeManager.call([ids.paused, ids.interrupted], context)

      expect(resumed.map(({ id, state }) => [id, state])).toEqual([[ids.paused, 'queued'], [ids.interrupted, 'queued']])
      expect(changed.map(({ download, attempt }) => [download.id, attempt.number])).toEqual([[ids.paused, 1], [ids.interrupted, 2]])
    })

    test('skips one gone or one neither paused nor interrupted (SH-5)', async () => {
      const { context, ids, changed } = await openSampleVault()

      const resumed = await ResumeManager.call([ids.reading, UNKNOWN, ids.onYourRemarkable, ids.paused], context)

      expect(resumed.map(({ id }) => id)).toEqual([ids.paused])
      expect((await Download.find(ids.reading)).state).toBe('reading')
      expect(changed.map(({ download }) => download.id)).toEqual([ids.paused])
    })
  })
})
