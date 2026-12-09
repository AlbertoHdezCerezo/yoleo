import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'

import { CloudStatusChanged } from '../../../../src/app/events/cloud/cloud_status_changed.js'
import { ConnectManager } from '../../../../src/app/managers/account/connect_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { AccountAlreadyConnectedError } from '../../../../src/app/models/errors.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { MessageClient } from '../../../../src/lib/messaging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { FakeBrowser } from '../../../support/browser/fake_runtime.js'
import { FakeApi, FakeCloud } from '../../../support/remarkable_cloud/fake_api.js'

const OTHER_CLOUD_ACCOUNT_ID = 'auth0|other-reader-fixture'

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

/** @returns {typeof FakeApi} the FakeApi, connecting to `cloud` as WebApi does to the browser's signed-in account */
const apiSignedInTo = cloud => class extends FakeApi {
  static connect (options) {
    return super.connect({ ...options, cloud })
  }
}

/** The popup's context, calling the manager with a fake cloud, and the side panel, following CloudStatusChanged. */
function aPopup () {
  const browser = new FakeBrowser()
  const logger = new Logger({ store: new MemoryLogStore() })
  const cloud = new FakeCloud()
  const context = new MessageClient({ runtime: browser.page('popup/index.html'), sender: 'popup', logger })
  const statuses = jest.fn()
  new MessageClient({ runtime: browser.page('side_panel/index.html'), sender: 'sidePanel', logger }).subscribe(CloudStatusChanged, statuses)
  const call = () => ConnectManager.call(context, { api: apiSignedInTo(cloud), logger })
  return { cloud, statuses, call }
}

describe('ConnectManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  describe('.call', () => {
    test('connects the account signed in to the cloud, and tells the other pages the cloud is connected', async () => {
      const popup = aPopup()

      const account = await popup.call()

      expect(account).toMatchObject({ cloudAccountId: popup.cloud.accountId, status: 'connected' })
      expect(await Account.find(account.id)).toMatchObject({ status: 'connected' })
      expect(account.toObject()).not.toHaveProperty('email')
      expect(popup.statuses).toHaveBeenCalledWith(expect.objectContaining({ state: 'connected', sender: 'popup' }))
    })

    test('connects the record of an account that connected before, so its history comes back (PA-7)', async () => {
      const popup = aPopup()
      const before = await Account.connect({ cloudAccountId: popup.cloud.accountId })
      await before.disconnect()

      const account = await popup.call()

      expect(account).toMatchObject({ id: before.id, status: 'connected' })
      expect(await Account.search()).toHaveLength(1)
    })

    test('raises the AccessLostError when nobody is signed in, storing nothing', async () => {
      const popup = aPopup()
      popup.cloud.signOut()

      expect(await rejectionOf(popup.call())).toBeInstanceOf(BaseApi.AccessLostError)
      expect(await Account.search()).toEqual([])
      expect(popup.statuses).not.toHaveBeenCalled()
    })

    test.each(['connected', 'accessLost'])('raises the AccountAlreadyConnectedError while an account is %s (PA-3)', async status => {
      const popup = aPopup()
      const inUse = await Account.connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID })
      if (status === 'accessLost') await inUse.loseAccess('signed-out')

      expect(await rejectionOf(popup.call())).toBeInstanceOf(AccountAlreadyConnectedError)
      expect(await Account.search()).toHaveLength(1)
      expect(popup.statuses).not.toHaveBeenCalled()
    })

    test('raises the NetworkError when the cloud does not answer, storing nothing', async () => {
      const popup = aPopup()
      popup.cloud.goOffline()

      expect(await rejectionOf(popup.call())).toBeInstanceOf(BaseApi.NetworkError)
      expect(await Account.search()).toEqual([])
      expect(popup.statuses).not.toHaveBeenCalled()
    })
  })
})
