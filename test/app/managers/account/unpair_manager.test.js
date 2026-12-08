import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'

import { CloudStatusChanged } from '../../../../src/app/events/cloud/cloud_status_changed.js'
import { UnpairManager } from '../../../../src/app/managers/account/unpair_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { NoAccountError } from '../../../../src/app/models/errors.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { MessageClient } from '../../../../src/lib/messaging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'

const CLOUD_ACCOUNT_ID = 'auth0|reader-fixture'

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

/** The Manager's context, calling the manager, and the popup, following CloudStatusChanged. */
function aManagerPage () {
  const browser = new FakeBrowser()
  const logger = new Logger({ store: new MemoryLogStore() })
  const context = new MessageClient({ runtime: browser.page('options/index.html'), sender: 'manager', logger })
  const statuses = jest.fn()
  new MessageClient({ runtime: browser.page('action/index.html'), sender: 'popup', logger }).subscribe(CloudStatusChanged, statuses)
  return { statuses, call: () => UnpairManager.call(context) }
}

describe('UnpairManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  const connected = () => Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })

  describe('.call', () => {
    test('disconnects a connected account, keeping its record, and tells the other pages YoLeo has no access (PA-4)', async () => {
      const page = aManagerPage()
      const before = await connected()

      const account = await page.call()

      expect(account).toMatchObject({ id: before.id, status: 'disconnected' })
      expect(await Account.find(before.id)).toMatchObject({ status: 'disconnected' })
      expect(page.statuses).toHaveBeenCalledWith(expect.objectContaining({ state: 'noAccess', sender: 'manager' }))
    })

    test('clears an account whose access was lost, keeping when and why (PA-6)', async () => {
      const page = aManagerPage()
      const before = await connected()
      await before.loseAccess('another-account')

      await page.call()

      expect(await Account.find(before.id)).toMatchObject({ status: 'disconnected', accessLostReason: 'another-account' })
      expect(await Account.current()).toBeNull()
    })

    test.each([
      ['there is no account', async () => {}],
      ['the account is disconnected already', async () => (await connected()).disconnect()]
    ])('raises the NoAccountError when %s', async (_, given) => {
      const page = aManagerPage()
      await given()

      expect(await rejectionOf(page.call())).toBeInstanceOf(NoAccountError)
      expect(page.statuses).not.toHaveBeenCalled()
    })
  })
})
