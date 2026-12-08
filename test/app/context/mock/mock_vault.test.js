import { IDBFactory } from 'fake-indexeddb'

import { ContextError } from '../../../../src/app/context/errors.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../../../src/app/context/mock/mock_vault.js'
import { ListManager } from '../../../../src/app/managers/configurations/list_manager.js'
import { Download } from '../../../../src/app/models/download.js'
import { BaseModel } from '../../../../src/lib/models/index.js'

describe('MockVault', () => {
  let indexedDB

  beforeEach(() => {
    indexedDB = new IDBFactory()
    // the sample notices publish NoticeCreated as they are saved
    BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
  })

  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  describe('.open', () => {
    test('seeds a vault the page managers read: Configurations.List returns the seeded configurations', async () => {
      const fixtures = MockFixtures.sample()
      await MockVault.open({ fixtures, indexedDB })

      const configurations = await ListManager.call()

      expect(configurations.map(({ id }) => id)).toEqual(fixtures.configurations.map(({ id }) => id))
    })

    test('gives a seeded download back as a Download', async () => {
      await MockVault.open({ fixtures: MockFixtures.sample(), indexedDB })

      const [download] = await Download.search({ state: 'failed' })

      expect(download).toBeInstanceOf(Download)
      expect((await download.latestAttempt()).failure).toMatchObject({ reason: 'TOO_LARGE' })
    })

    test('opens a database of its own for each story', async () => {
      await MockVault.open({ fixtures: MockFixtures.sample(), indexedDB })
      const empty = new MockFixtures({ account: null, configurations: [], downloads: [] })
      await MockVault.open({ fixtures: empty, indexedDB })

      expect(await Download.search()).toEqual([])
    })

    test('raises the ContextError of a fixture that does not validate, and deletes the vault', async () => {
      const fixtures = MockFixtures.sample()
      fixtures.configurations = [new DownloadConfiguration({ kind: 'default', folderPath: 'not-absolute' })]

      await expect(MockVault.open({ fixtures, indexedDB })).rejects.toThrow(ContextError)

      expect(await indexedDB.databases()).toEqual([])
    })
  })

  describe('#delete', () => {
    test('deletes its database', async () => {
      const vault = await MockVault.open({ fixtures: MockFixtures.sample(), indexedDB })

      await vault.delete()

      expect((await indexedDB.databases()).map(({ name }) => name)).toEqual([])
    })
  })
})
