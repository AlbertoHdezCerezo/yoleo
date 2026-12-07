import { ConfigurationsListed } from '../../../../src/app/events/configurations/configurations_listed.js'
import { ListConfigurations } from '../../../../src/app/events/configurations/list_configurations.js'
import { ListManager } from '../../../../src/app/managers/configurations/list_manager.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { handled, useEmptyDatabase } from '../../../support/managers.js'

const SITE = 'arxiv.org'
const OTHER_SITE = 'example.org'
const FOLDER_PATH = '/Private papers'

async function storedSite (site) {
  const configuration = new DownloadConfiguration({ kind: 'site', site, folderPath: FOLDER_PATH })
  await configuration.save()
  return configuration
}

const listFromPopup = () => new ListConfigurations({}, { sender: 'popup' })

describe('ListManager', () => {
  beforeEach(async () => {
    await useEmptyDatabase(['downloadConfigurations'])
  })

  describe('#run', () => {
    test('lists only the default, created, when nothing is stored', async () => {
      const { reply } = await handled(ListManager, listFromPopup())

      expect(reply).toBeInstanceOf(ConfigurationsListed)
      expect(reply.configurations).toEqual([expect.objectContaining({ id: expect.any(String), kind: 'default' })])
      expect((await DownloadConfiguration.search()).map(configuration => configuration.toObject())).toEqual(reply.configurations)
    })

    test("lists the default first, then the websites' by name, each with its id", async () => {
      const other = await storedSite(OTHER_SITE)
      const site = await storedSite(SITE)

      const { reply } = await handled(ListManager, listFromPopup())

      expect(reply.configurations).toEqual([
        (await DownloadConfiguration.default()).toObject(),
        site.toObject(),
        other.toObject()
      ])
    })

    test('logs no website name nor folder path', async () => {
      await storedSite(SITE)

      const { logs } = await handled(ListManager, listFromPopup())

      expect(logs.join('\n')).not.toContain(SITE)
      expect(logs.join('\n')).not.toContain(FOLDER_PATH)
    })
  })
})
