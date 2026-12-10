import { Download } from '../../../../src/app/models/download.js'
import { CancelManager } from '../../../../src/app/managers/downloads/cancel_manager.js'
import { closeSampleVault, openSampleVault, UNKNOWN } from './sample_vault.js'

const latestOf = async id => (await Download.find(id)).latestAttempt()

afterEach(closeSampleVault)

describe('CancelManager', () => {
  describe('.call', () => {
    test('cancels each download, returns them, and tells the other pages', async () => {
      const { context, ids, changed } = await openSampleVault()

      const cancelled = await CancelManager.call([ids.queued, ids.paused], context)

      expect(cancelled.map(({ id, state }) => [id, state])).toEqual([[ids.queued, 'cancelled'], [ids.paused, 'cancelled']])
      expect((await latestOf(ids.queued)).finishedAt).not.toBeNull()
      expect(changed.map(({ download }) => [download.id, download.state])).toEqual([[ids.queued, 'cancelled'], [ids.paused, 'cancelled']])
    })

    test('skips one gone or one its state refuses: sending, or finished (SH-5)', async () => {
      const { context, ids, changed } = await openSampleVault()

      const cancelled = await CancelManager.call([ids.failed, UNKNOWN, ids.sending, ids.reading], context)

      expect(cancelled.map(({ id }) => id)).toEqual([ids.reading])
      expect((await Download.find(ids.failed)).state).toBe('failed')
      expect(changed.map(({ download }) => download.id)).toEqual([ids.reading])
    })
  })
})
