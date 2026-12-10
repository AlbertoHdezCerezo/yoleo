import { IDBFactory } from 'fake-indexeddb'

import { DATABASE_STORES, DATABASE_VERSION } from '../../../../src/app/models/database_schema.js'
import { MockFixtures, SampleLinks } from '../../../../src/app/context/mock/mock_fixtures.js'
import { ContextError } from '../../../../src/app/context/errors.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { Account } from '../../../../src/app/models/account.js'
import { Attempt } from '../../../../src/app/models/attempt.js'
import { Download } from '../../../../src/app/models/download.js'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { NOTICE_KINDS, Notice } from '../../../../src/app/models/notice.js'
import StateLabel from '../../../../src/lib/ui_framework/components/state_label.js'
import { DocumentLink } from '../../../../src/lib/link_scraper/document_link.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../../src/lib/storage/index.js'

// The words a key holding a secret would have (SE-5).
const SECRET_KEY = /token|cookie|code|key|password/i

/** @returns {string[]} every key in the value, nested ones included */
const keysOf = value => {
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, nested]) => [key, ...keysOf(nested)])
}

describe('MockFixtures', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
    // the sample notices publish NoticeCreated as they are saved
    BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
  })

  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  describe('.sample', () => {
    test('has one download in each state a download can be in, each with its attempt in that state', () => {
      const { downloads } = MockFixtures.sample()

      expect(downloads.map(({ download }) => download.state).toSorted()).toEqual(StateLabel.downloadStates.toSorted())
      downloads.forEach(({ download, attempts }) => expect(attempts.map(({ state }) => state)).toEqual([download.state]))
    })

    test('has a connected account', () => {
      const { account } = MockFixtures.sample()

      expect(account).toBeInstanceOf(Account)
      expect(account.status).toBe('connected')
    })

    test('has the default configuration first, then websites\'', () => {
      const { configurations } = MockFixtures.sample()

      expect(configurations.map(({ kind }) => kind)).toEqual(['default', 'site', 'site'])
    })

    test('has a notice of each kind, newest first, the first four unread', () => {
      const { notices } = MockFixtures.sample()

      expect(notices.map(({ kind }) => kind).toSorted()).toEqual([...NOTICE_KINDS].toSorted())
      expect(notices.map(({ at }) => at)).toEqual(notices.map(({ at }) => at).toSorted().toReversed())
      expect(notices.map(({ read }) => read)).toEqual([false, false, false, false, true, true])
    })

    test('has the links on the sample page, in page order', () => {
      const { pageLinks } = MockFixtures.sample()

      expect(pageLinks.every(link => link instanceof DocumentLink)).toBe(true)
      expect(pageLinks.map(({ url }) => url)).toEqual([SampleLinks.PAPER, SampleLinks.SUPPLEMENTARY, SampleLinks.SLIDES])
    })

    test('has a preview of each sample link, by its URL, one for each check a preview can have', () => {
      const { previews } = MockFixtures.sample()
      const sampled = Object.values(SampleLinks).filter(url => url !== SampleLinks.SUPPLEMENTARY && url !== SampleLinks.SLIDES)

      expect(Object.keys(previews).toSorted()).toEqual(sampled.toSorted())
      Object.entries(previews).forEach(([url, preview]) => expect(preview.url).toBe(url))
      expect(new Set(Object.values(previews).flatMap(({ checks }) => checks.map(({ kind }) => kind)))).toEqual(new Set([
        'unreadable', 'offline', 'webPage', 'unsupportedFormat', 'overSizeLimit', 'overCloudLimit', 'sentBefore', 'plainHttp'
      ]))
    })

    test('has the cloud’s folders, some nested', () => {
      const { folders } = MockFixtures.sample()

      expect(folders.every(folder => folder instanceof BaseApi.Folder)).toBe(true)
      expect(folders.some(({ parentId }) => parentId !== null)).toBe(true)
    })

    test('holds no token, cookie, pairing code or key (SE-5)', () => {
      const { account, configurations, downloads, notices } = MockFixtures.sample()
      const objects = [account, ...configurations, ...downloads.flatMap(({ download, attempts }) => [download, ...attempts]), ...notices]

      expect(objects.flatMap(model => keysOf(model.toObject())).filter(key => SECRET_KEY.test(key))).toEqual([])
    })
  })

  describe('.accessLostAccount', () => {
    test('is an account whose access was lost, waiting to be cleared', () => {
      expect(MockFixtures.accessLostAccount().status).toBe('accessLost')
    })
  })

  describe('#save', () => {
    test('saves the account, the configurations and the downloads, through the models', async () => {
      await MockFixtures.sample().save()

      expect(await Account.current()).toMatchObject({ cloudAccountId: 'cloud-account-fixture', status: 'connected' })
      expect((await DownloadConfiguration.sites()).map(({ site }) => site).toSorted()).toEqual(['books.example', 'papers.example'])
      expect(await Download.search()).toHaveLength(StateLabel.downloadStates.length)
    })

    test('saves each attempt pointing at its download, the account and the default configuration', async () => {
      const fixtures = MockFixtures.sample()
      await fixtures.save()

      const [download] = await Download.search({ state: 'onYourRemarkable' })
      const [attempt] = await download.attempts()
      expect(attempt).toBeInstanceOf(Attempt)
      expect(attempt.accountId).toBe(fixtures.account.id)
      expect(attempt.configuration).toMatchObject({ kind: 'default', folderPath: '/YoLeo' })
    })

    test('saves the notices', async () => {
      const fixtures = MockFixtures.sample()

      await fixtures.save()

      expect((await Notice.newestFirst()).map(({ id }) => id)).toEqual(fixtures.notices.map(({ id }) => id))
    })

    test('saves what a story changed: no account, no downloads', async () => {
      const fixtures = MockFixtures.sample()
      fixtures.account = null
      fixtures.downloads = []

      await fixtures.save()

      expect(await Account.current()).toBeNull()
      expect(await Download.search()).toEqual([])
    })

    test('raises a ContextError for a fixture that does not validate', async () => {
      const fixtures = MockFixtures.sample()
      fixtures.configurations = [new DownloadConfiguration({ kind: 'default', folderPath: 'not-absolute' })]

      await expect(fixtures.save()).rejects.toThrow(ContextError)
    })
  })
})
