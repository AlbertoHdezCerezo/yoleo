import { IDBFactory } from 'fake-indexeddb'

import { DATABASE_STORES, DATABASE_VERSION } from '../../../../src/app/models/database_schema.js'
import { DownloadsAnswers } from '../../../../src/app/context/mock/downloads_answers.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures, SampleLinks } from '../../../../src/app/context/mock/mock_fixtures.js'
import { NoAccount } from '../../../../src/app/events/account/no_account.js'
import { DownloadPreviewed } from '../../../../src/app/events/downloads/download_previewed.js'
import { DownloadStarted } from '../../../../src/app/events/downloads/download_started.js'
import { PreviewManager } from '../../../../src/app/managers/downloads/preview_manager.js'
import { StartManager } from '../../../../src/app/managers/downloads/start_manager.js'
import { Download } from '../../../../src/app/models/download.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

const OTHER_LINK = 'https://books.example/field-notes.pdf'

/**
 * @param {object} [options]
 * @param {boolean} [options.account] whether an account is connected
 * @returns {Promise<{ context: MockApplicationContext, fixtures: MockFixtures }>} a context answering from the fixtures, saved
 */
const answering = async ({ account = true } = {}) => {
  const fixtures = MockFixtures.sample()
  if (!account) fixtures.account = null
  fixtures.downloads = []
  const context = new MockApplicationContext({ replyDelayMs: 0 })
  // the sample notices publish their events as they are saved
  BaseModel.usePublisher(context)
  await fixtures.save()
  new DownloadsAnswers({ context, previews: fixtures.previews }).register()
  return { context, fixtures }
}

describe('DownloadsAnswers', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
  })

  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  describe('#register', () => {
    test('answers Downloads.Preview with the fixture of the link', async () => {
      const { context, fixtures } = await answering()

      const reply = await PreviewManager.trigger(context, { link: SampleLinks.SEVERAL })

      expect(reply).toBeInstanceOf(DownloadPreviewed)
      expect(reply.preview).toEqual(fixtures.previews[SampleLinks.SEVERAL])
    })

    test('answers Downloads.Preview with a ready PDF in the configured folder for a link the fixtures don’t hold', async () => {
      const { context } = await answering()

      const reply = await PreviewManager.trigger(context, { link: OTHER_LINK })

      expect(reply).toBeInstanceOf(DownloadPreviewed)
      expect(reply.preview).toMatchObject({ url: OTHER_LINK, site: 'books.example', format: 'pdf', folderPath: '/Books', checks: [] })
    })

    test('answers Downloads.Start by starting the download in the vault', async () => {
      const { context } = await answering()

      const reply = await StartManager.trigger(context, { link: OTHER_LINK, name: 'Field notes', folderPath: '/Books' })

      expect(reply).toBeInstanceOf(DownloadStarted)
      const [download] = await Download.search()
      expect(reply.download).toMatchObject({ id: download.id, link: OTHER_LINK, name: 'Field notes', folderPath: '/Books' })
      expect(reply.attempt).toMatchObject({ downloadId: download.id })
    })

    test.each([
      ['Downloads.Preview', PreviewManager, { link: OTHER_LINK }],
      ['Downloads.Start', StartManager, { link: OTHER_LINK, name: 'Field notes' }]
    ])('answers %s with NoAccount when no account is connected', async (_name, Manager, fields) => {
      const { context } = await answering({ account: false })

      expect(await Manager.trigger(context, fields)).toBeInstanceOf(NoAccount)
    })
  })
})
