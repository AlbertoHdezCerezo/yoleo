import { IDBFactory } from 'fake-indexeddb'

import { CloudConnection } from '../../../src/app/cloud/index.js'
import { Account } from '../../../src/app/models/account.js'
import { NoAccountError } from '../../../src/app/models/errors.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../src/lib/storage/index.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'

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

/** A connection to a fake cloud, counting how many times it connects, and the store of its logs. */
function aConnection (cloud = new FakeCloud()) {
  const store = new MemoryLogStore()
  const connects = []
  const connect = (options) => {
    connects.push(options)
    return FakeApi.connect({ ...options, cloud })
  }
  return { cloud, store, connects, connection: new CloudConnection({ connect, logger: new Logger({ store }) }) }
}

/** @returns {string[]} every log line, its text and its context */
const logged = store => store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`)

describe('CloudConnection', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  describe('.forPage', () => {
    test('gives a connection of its own each time, connecting nothing yet', () => {
      const connection = CloudConnection.forPage()

      expect(connection).toBeInstanceOf(CloudConnection)
      expect(CloudConnection.forPage()).not.toBe(connection)
    })
  })

  describe('#account', () => {
    test('connects once for two calls at once, and resolves both with the signed-in account', async () => {
      const { cloud, connects, connection } = aConnection()

      const [first, second] = await Promise.all([connection.account(), connection.account()])

      expect(connects).toHaveLength(1)
      expect(first).toBe(second)
      expect(first.id).toBe(cloud.accountId)
    })

    test('reuses the account it connected to', async () => {
      const { connects, connection } = aConnection()
      const first = await connection.account()

      expect(await connection.account()).toBe(first)
      expect(connects).toHaveLength(1)
    })

    test('connects again after a failure', async () => {
      const { cloud, connects, connection } = aConnection()
      cloud.goOffline()

      expect(await rejectionOf(connection.account())).toBeInstanceOf(BaseApi.NetworkError)

      cloud.goOnline()
      expect((await connection.account()).id).toBe(cloud.accountId)
      expect(connects).toHaveLength(2)
    })
  })

  describe('#connectedAccount', () => {
    test('raises a NoAccountError when YoLeo has no connected account, without calling the cloud', async () => {
      const { connects, connection } = aConnection()

      expect(await rejectionOf(connection.connectedAccount())).toBeInstanceOf(NoAccountError)
      expect(connects).toHaveLength(0)
    })

    test('resolves with the signed-in account when it is the one YoLeo is connected to', async () => {
      const { cloud, connection } = aConnection()
      await Account.connect({ cloudAccountId: cloud.accountId })

      expect(await connection.connectedAccount()).toBe(await connection.account())
      expect((await Account.connected()).status).toBe('connected')
    })

    test('records the access as lost, signed out, and raises the AccessLostError when nobody is signed in', async () => {
      const { cloud, connection } = aConnection()
      await Account.connect({ cloudAccountId: cloud.accountId })
      cloud.signOut()

      const error = await rejectionOf(connection.connectedAccount())

      expect(error).toBeInstanceOf(BaseApi.AccessLostError)
      expect(error.reason).toBe('signed-out')
      expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'signed-out' })
    })

    test('records the access as lost to another account, raises the AccessLostError, and connects again next time', async () => {
      const { connects, connection } = aConnection()
      await Account.connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID })

      const error = await rejectionOf(connection.connectedAccount())

      expect(error).toBeInstanceOf(BaseApi.AccessLostError)
      expect(error.reason).toBe('another-account')
      expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'another-account' })
      await connection.account()
      expect(connects).toHaveLength(3)
    })

    test('connects again, once, when it kept another account: one connected from a page since', async () => {
      let cloud = new FakeCloud()
      const connect = (options) => FakeApi.connect({ ...options, cloud })
      const connection = new CloudConnection({ connect, logger: new Logger({ store: new MemoryLogStore() }) })
      const first = await Account.connect({ cloudAccountId: cloud.accountId })
      await connection.connectedAccount()
      await first.disconnect()
      cloud = new FakeCloud()
      await Account.connect({ cloudAccountId: cloud.accountId })

      expect((await connection.connectedAccount()).id).toBe(cloud.accountId)
      expect((await Account.current()).status).toBe('connected')
    })
  })

  describe('#checkConnectivity', () => {
    test('resolves when the account YoLeo is connected to answers', async () => {
      const { cloud, connection } = aConnection()
      await Account.connect({ cloudAccountId: cloud.accountId })

      await expect(connection.checkConnectivity()).resolves.toBeUndefined()
      expect((await Account.connected()).status).toBe('connected')
    })

    test('raises a NoAccountError when YoLeo has no connected account, without calling the cloud', async () => {
      const { connects, connection } = aConnection()

      expect(await rejectionOf(connection.checkConnectivity())).toBeInstanceOf(NoAccountError)
      expect(connects).toHaveLength(0)
    })

    test('records the access as lost when the check finds it lost, and connects again next time', async () => {
      const { cloud, connects, connection } = aConnection()
      await Account.connect({ cloudAccountId: cloud.accountId })
      await connection.account()
      cloud.failNext('Account#checkConnectivity', new FakeApi.AccessLostError('signed out', { reason: 'signed-out' }))

      const error = await rejectionOf(connection.checkConnectivity())

      expect(error).toBeInstanceOf(BaseApi.AccessLostError)
      expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'signed-out' })
      await connection.account()
      expect(connects).toHaveLength(2)
    })

    test('raises the NetworkError when the cloud does not answer, and keeps the account connected', async () => {
      const { cloud, connection } = aConnection()
      await Account.connect({ cloudAccountId: cloud.accountId })
      cloud.goOffline()

      expect(await rejectionOf(connection.checkConnectivity())).toBeInstanceOf(BaseApi.NetworkError)
      expect((await Account.current()).status).toBe('connected')
    })
  })

  describe('#forget', () => {
    test('makes the next call connect again', async () => {
      const { connects, connection } = aConnection()
      const first = await connection.account()

      connection.forget()

      expect(await connection.account()).not.toBe(first)
      expect(connects).toHaveLength(2)
    })
  })

  test('never logs an account id or an e-mail address', async () => {
    const { cloud, store, connection } = aConnection()
    await Account.connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID })

    await rejectionOf(connection.connectedAccount())
    connection.forget()
    cloud.signOut()
    await rejectionOf(connection.account())

    const lines = logged(store)
    expect(lines.length).toBeGreaterThan(0)
    ;[cloud.accountId, cloud.email, OTHER_CLOUD_ACCOUNT_ID].forEach(secret => {
      expect(lines.join('\n')).not.toContain(secret)
    })
  })
})
