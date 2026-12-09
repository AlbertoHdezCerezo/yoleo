import { IDBFactory } from 'fake-indexeddb'

import { ListManager } from '../../../../src/app/managers/configurations/list_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

async function storedSite (site) {
  const configuration = new DownloadConfiguration({ kind: 'site', site, folderPath: '/Papers' })
  await configuration.save()
  return configuration
}

const idsOf = configurations => configurations.map(({ id }) => id)

describe('ListManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  })

  describe('.call', () => {
    test('lists only the default, created and stored, when nothing is stored', async () => {
      const configurations = await ListManager.call()

      expect(configurations).toEqual([expect.objectContaining({ kind: 'default', id: expect.any(String) })])
      expect(idsOf(await DownloadConfiguration.search())).toEqual(idsOf(configurations))
    })

    test("lists the default first, then the websites' by name", async () => {
      const other = await storedSite('example.org')
      const site = await storedSite('arxiv.org')

      const configurations = await ListManager.call()

      expect(idsOf(configurations)).toEqual([(await DownloadConfiguration.default()).id, site.id, other.id])
    })
  })
})
