import { IDBFactory } from 'fake-indexeddb'

import { DeleteManager } from '../../../../src/app/managers/configurations/delete_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

async function storedSite (site) {
  const configuration = new DownloadConfiguration({ kind: 'site', site, folderPath: '/Papers' })
  await configuration.save()
  return configuration
}

const storedIds = async () => (await DownloadConfiguration.search()).map(({ id }) => id)

describe('DeleteManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  })

  describe('.call', () => {
    test("deletes two websites' configurations, and gives them", async () => {
      const site = await storedSite('arxiv.org')
      const other = await storedSite('example.org')

      const deleted = await DeleteManager.call([site.id, other.id])

      deleted.forEach(configuration => expect(configuration).toBeInstanceOf(DownloadConfiguration))
      expect(deleted.map(({ id }) => id)).toEqual([site.id, other.id])
      expect(await storedIds()).toEqual([])
    })

    test('never deletes the default, and still deletes the others', async () => {
      const byDefault = await DownloadConfiguration.default()
      const site = await storedSite('arxiv.org')
      const other = await storedSite('example.org')

      const deleted = await DeleteManager.call([site.id, byDefault.id, other.id])

      expect(deleted.map(({ id }) => id)).toEqual([site.id, other.id])
      expect(await storedIds()).toEqual([byDefault.id])
    })

    test('skips an id with no configuration, and still deletes the others', async () => {
      const site = await storedSite('arxiv.org')

      const deleted = await DeleteManager.call(['unknown-id', site.id])

      expect(deleted.map(({ id }) => id)).toEqual([site.id])
      expect(await storedIds()).toEqual([])
    })
  })
})
