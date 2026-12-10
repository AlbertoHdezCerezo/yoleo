import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { ListManager } from '../../../../src/app/managers/downloads/list_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { Download } from '../../../../src/app/models/download.js'
import { DATABASE_STORES } from '../../../../src/app/models/database_schema.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

/** @returns {Promise<Download>} a download of `name`, asked for on 8 December 2026 at `hour` */
const startedAt = (hour, name) => Download.start({ link: `https://example.com/${name}.pdf`, now: () => new Date(Date.UTC(2026, 11, 8, hour)) })

describe('ListManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
    // Downloads and attempts publish their events as they are saved.
    BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
  })

  describe('.call', () => {
    test('lists every download, newest first', async () => {
      await startedAt(9, 'oldest')
      await startedAt(11, 'newest')
      await startedAt(10, 'middle')

      const downloads = await ListManager.call()

      expect(downloads.map(download => download.name)).toEqual(['newest', 'middle', 'oldest'])
      downloads.forEach(download => expect(download).toBeInstanceOf(Download))
    })

    test('gives each download with its attempts, by number', async () => {
      // No account: attempt 1 fails at once, and may be retried (DL-15).
      const download = await startedAt(9, 'retried')
      await Account.connect({ cloudAccountId: 'auth0|reader-fixture' })
      await download.retry()

      const [listed] = await ListManager.call()

      expect((await listed.attempts()).map(attempt => [attempt.number, attempt.state])).toEqual([[1, 'failed'], [2, 'queued']])
    })

    test('lists none when nothing was downloaded', async () => {
      expect(await ListManager.call()).toEqual([])
    })
  })
})
