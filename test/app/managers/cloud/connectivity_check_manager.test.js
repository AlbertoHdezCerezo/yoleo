import { IDBFactory } from 'fake-indexeddb'

import { ConnectivityCheckManager } from '../../../../src/app/managers/cloud/connectivity_check_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { RemarkableCloudConnection } from '../../../../src/app/utils/remarkable_cloud_connection.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { FakeApi, FakeCloud } from '../../../support/remarkable_cloud/fake_api.js'

/** A fake cloud, and a page's connection to it. */
function aCloud () {
  const cloud = new FakeCloud()
  const logger = new Logger({ store: new MemoryLogStore() })
  return { cloud, connection: new RemarkableCloudConnection({ connect: options => FakeApi.connect({ ...options, cloud }), logger }) }
}

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

const connect = cloud => Account.connect({ cloudAccountId: cloud.accountId })

describe('ConnectivityCheckManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  describe('.call', () => {
    test('is connected when the account YoLeo is connected to answers', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)

      expect(await ConnectivityCheckManager.call({ cloud: connection })).toBe('connected')
    })

    test('is noAccess when no account is connected', async () => {
      const { connection } = aCloud()

      expect(await ConnectivityCheckManager.call({ cloud: connection })).toBe('noAccess')
    })

    test('is noAccess when the access is lost, and records it on the account', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)
      cloud.signOut()

      expect(await ConnectivityCheckManager.call({ cloud: connection })).toBe('noAccess')
      expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'signed-out' })
    })

    test('is notConnected when the cloud does not answer', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)
      cloud.goOffline()

      expect(await ConnectivityCheckManager.call({ cloud: connection })).toBe('notConnected')
    })

    test('raises any other error, such as an answer YoLeo does not read', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)
      cloud.failNext('Account#checkConnectivity', new FakeApi.ProtocolError('unexpected answer'))

      expect(await rejectionOf(ConnectivityCheckManager.call({ cloud: connection }))).toBeInstanceOf(BaseApi.ProtocolError)
    })
  })
})
