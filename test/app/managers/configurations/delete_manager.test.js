import { ConfigurationsDeleted, DEFAULT_REASON, NOT_FOUND_REASON } from '../../../../src/app/events/configurations/configurations_deleted.js'
import { DeleteConfigurations } from '../../../../src/app/events/configurations/delete_configurations.js'
import { DeleteManager } from '../../../../src/app/managers/configurations/delete_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { EventRejected } from '../../../../src/lib/events/index.js'
import { handled, useEmptyDatabase } from '../../../support/managers.js'

const SITE = 'arxiv.org'
const OTHER_SITE = 'example.org'
const FOLDER_PATH = '/Private papers'

async function storedSite (site) {
  const configuration = new DownloadConfiguration({ kind: 'site', site, folderPath: FOLDER_PATH })
  await configuration.save()
  return configuration
}

const deleteFromPopup = ids => new DeleteConfigurations({ ids }, { sender: 'popup' })
const storedIds = async () => (await DownloadConfiguration.search()).map(({ id }) => id)

describe('DeleteManager', () => {
  beforeEach(async () => {
    await useEmptyDatabase(['downloadConfigurations'])
  })

  describe('#run', () => {
    test("deletes two websites' configurations", async () => {
      const site = await storedSite(SITE)
      const other = await storedSite(OTHER_SITE)

      const { reply } = await handled(DeleteManager, deleteFromPopup([site.id, other.id]))

      expect(reply).toBeInstanceOf(ConfigurationsDeleted)
      expect(reply.succeeded).toEqual([site.id, other.id])
      expect(reply.failed).toEqual([])
      expect(await storedIds()).toEqual([])
    })

    test('never deletes the default, and still deletes the others', async () => {
      const byDefault = await DownloadConfiguration.default()
      const site = await storedSite(SITE)
      const other = await storedSite(OTHER_SITE)

      const { reply } = await handled(DeleteManager, deleteFromPopup([site.id, byDefault.id, other.id]))

      expect(reply.succeeded).toEqual([site.id, other.id])
      expect(reply.failed).toEqual([{ id: byDefault.id, reason: DEFAULT_REASON }])
      expect(await storedIds()).toEqual([byDefault.id])
    })

    test('reports an id with no configuration as not found', async () => {
      const site = await storedSite(SITE)

      const { reply } = await handled(DeleteManager, deleteFromPopup(['unknown-id', site.id]))

      expect(reply.succeeded).toEqual([site.id])
      expect(reply.failed).toEqual([{ id: 'unknown-id', reason: NOT_FOUND_REASON }])
    })

    test('rejects an empty list of ids', async () => {
      const { reply } = await handled(DeleteManager, deleteFromPopup([]))

      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply.validationErrors).toEqual([expect.objectContaining({ field: 'ids', rule: 'idsAreNotEmpty' })])
    })

    test('logs no website name nor folder path', async () => {
      const site = await storedSite(SITE)

      const { logs } = await handled(DeleteManager, deleteFromPopup([site.id]))

      expect(logs.join('\n')).not.toContain(SITE)
      expect(logs.join('\n')).not.toContain(FOLDER_PATH)
    })
  })
})
