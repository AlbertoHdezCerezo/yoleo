import { Download } from '../../../../src/app/models/download.js'
import { PauseManager } from '../../../../src/app/managers/downloads/pause_manager.js'
import { closeSampleVault, openSampleVault, UNKNOWN } from './sample_vault.js'

const latestOf = async id => (await Download.find(id)).latestAttempt()

afterEach(closeSampleVault)

describe('PauseManager', () => {
  describe('.call', () => {
    test('pauses each download, returns them, and tells the other pages with a DownloadChanged for each', async () => {
      const { context, ids, changed } = await openSampleVault()

      const paused = await PauseManager.call([ids.reading, ids.queued], context)

      expect(paused.map(({ id, state }) => [id, state])).toEqual([[ids.reading, 'paused'], [ids.queued, 'paused']])
      expect((await Download.find(ids.reading)).state).toBe('paused')
      expect((await latestOf(ids.reading)).steps.at(-1).state).toBe('paused')
      expect(changed.map(({ download, attempt }) => [download.id, download.state, attempt.state])).toEqual([[ids.reading, 'paused', 'paused'], [ids.queued, 'paused', 'paused']])
    })

    test('skips, and leaves as it is, one gone or one its state refuses: sending, or finished (SH-5)', async () => {
      const { context, ids, changed } = await openSampleVault()

      const paused = await PauseManager.call([ids.sending, UNKNOWN, ids.onYourRemarkable, ids.reading], context)

      expect(paused.map(({ id }) => id)).toEqual([ids.reading])
      expect((await Download.find(ids.sending)).state).toBe('sending')
      expect(changed.map(({ download }) => download.id)).toEqual([ids.reading])
    })
  })
})
