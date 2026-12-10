import { Download } from '../../../../src/app/models/download.js'
import { ClearManager } from '../../../../src/app/managers/downloads/clear_manager.js'
import { closeSampleVault, openSampleVault } from './sample_vault.js'

afterEach(closeSampleVault)

describe('ClearManager', () => {
  describe('.call', () => {
    test('removes every finished download, and the ones under way stay (UC22)', async () => {
      const { context, ids, removed } = await openSampleVault()
      const finished = [ids.cancelled, ids.interrupted, ids.failed, ids.onYourRemarkable].toSorted()

      const gone = await ClearManager.call(context)

      expect(gone.map(({ id }) => id).toSorted()).toEqual(finished)
      expect(removed.map(removedIds => removedIds.toSorted())).toEqual([finished])
      expect((await Download.search()).map(({ state }) => state).toSorted()).toEqual(['paused', 'queued', 'reading', 'sending'])
    })
  })
})
