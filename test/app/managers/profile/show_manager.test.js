import { IDBFactory } from 'fake-indexeddb'

import { ShowManager } from '../../../../src/app/managers/profile/show_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'

const CLOUD_ACCOUNT_ID = 'auth0|reader-fixture'

describe('ShowManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  describe('.call', () => {
    test('gives the connected account, and since when', async () => {
      const account = await Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID, now: () => new Date('2026-12-05T10:00:00.000Z') })

      expect(await ShowManager.call()).toMatchObject({ id: account.id, status: 'connected', connectedAt: '2026-12-05T10:00:00.000Z' })
    })

    test('gives the account whose access was lost, with when and why', async () => {
      const account = await Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })
      await account.loseAccess('signed-out', { now: () => new Date('2026-12-06T10:00:00.000Z') })

      expect(await ShowManager.call()).toMatchObject({
        id: account.id,
        status: 'accessLost',
        accessLostAt: '2026-12-06T10:00:00.000Z',
        accessLostReason: 'signed-out'
      })
    })

    test.each([
      ['there is no account', async () => {}],
      ['the account is disconnected', async () => (await Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })).disconnect()]
    ])('is null when %s', async (_, given) => {
      await given()

      expect(await ShowManager.call()).toBeNull()
    })
  })
})
