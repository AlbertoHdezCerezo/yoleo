import { IDBFactory } from 'fake-indexeddb'

import { DEFAULT_REASON, DeleteManager, NOT_FOUND_REASON } from '../../../../src/app/managers/configurations/delete_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { BatchFailure, BatchOutcome } from '../../../../src/lib/managers/index.js'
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
    test("deletes two websites' configurations", async () => {
      const site = await storedSite('arxiv.org')
      const other = await storedSite('example.org')

      const outcome = await DeleteManager.call([site.id, other.id])

      expect(outcome).toBeInstanceOf(BatchOutcome)
      expect(outcome.succeeded).toEqual([site.id, other.id])
      expect(outcome.failed).toEqual([])
      expect(await storedIds()).toEqual([])
    })

    test('never deletes the default, and still deletes the others', async () => {
      const byDefault = await DownloadConfiguration.default()
      const site = await storedSite('arxiv.org')
      const other = await storedSite('example.org')

      const outcome = await DeleteManager.call([site.id, byDefault.id, other.id])

      expect(outcome.succeeded).toEqual([site.id, other.id])
      expect(outcome.failed).toEqual([new BatchFailure({ id: byDefault.id, reason: DEFAULT_REASON })])
      expect(await storedIds()).toEqual([byDefault.id])
    })

    test('reports an id with no configuration as not found', async () => {
      const site = await storedSite('arxiv.org')

      const outcome = await DeleteManager.call(['unknown-id', site.id])

      expect(outcome.succeeded).toEqual([site.id])
      expect(outcome.failed).toEqual([new BatchFailure({ id: 'unknown-id', reason: NOT_FOUND_REASON })])
    })
  })
})
