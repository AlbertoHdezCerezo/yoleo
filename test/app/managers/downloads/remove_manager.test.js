import { Download } from '../../../../src/app/models/download.js'
import { RemoveManager } from '../../../../src/app/managers/downloads/remove_manager.js'
import { closeSampleVault, openSampleVault, UNKNOWN } from './sample_vault.js'

afterEach(closeSampleVault)

describe('RemoveManager', () => {
  describe('.call', () => {
    test('removes the finished downloads, returns them, and names them in one DownloadsRemoved', async () => {
      const { context, ids, removed } = await openSampleVault()

      const gone = await RemoveManager.call([ids.failed, ids.reading, ids.cancelled], context)

      expect(gone.map(({ id }) => id)).toEqual([ids.failed, ids.cancelled])
      expect(removed).toEqual([[ids.failed, ids.cancelled]])
      expect((await Download.search()).map(({ id }) => id)).not.toContain(ids.failed)
      expect((await Download.find(ids.reading)).state).toBe('reading')
    })

    test('removing nothing it can tells nobody', async () => {
      const { context, ids, removed } = await openSampleVault()

      expect(await RemoveManager.call([UNKNOWN, ids.sending], context)).toEqual([])
      expect(removed).toEqual([])
    })
  })
})
