import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../../../src/app/context/mock/mock_vault.js'
import { ListManager } from '../../../../src/app/managers/downloads/list_manager.js'
import { Download } from '../../../../src/app/models/download.js'
import { BaseModel } from '../../../../src/lib/models/index.js'

describe('ListManager', () => {
  // the sample's notices publish NoticeCreated as the vault saves them
  beforeEach(() => BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' })))
  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  describe('.call', () => {
    test('lists every download as a Download, newest first', async () => {
      const fixtures = MockFixtures.sample()
      // seeded oldest first, so the order is the manager's
      fixtures.downloads = fixtures.downloads.toReversed()
      await MockVault.open({ fixtures, indexedDB: new IDBFactory() })

      const downloads = await ListManager.call()

      expect(downloads.every(download => download instanceof Download)).toBe(true)
      expect(downloads.map(({ id }) => id)).toEqual(fixtures.downloads.toReversed().map(({ download }) => download.id))
    })

    test('lists none when there are none', async () => {
      await MockVault.open({ fixtures: new MockFixtures({ account: null, configurations: [], downloads: [] }), indexedDB: new IDBFactory() })

      expect(await ListManager.call()).toEqual([])
    })
  })
})
