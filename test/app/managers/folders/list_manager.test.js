import { IDBFactory } from 'fake-indexeddb'

import { ListManager } from '../../../../src/app/managers/folders/list_manager.js'
import { Account } from '../../../../src/app/models/account.js'
import { NoAccountError } from '../../../../src/app/models/errors.js'
import { RemarkableCloudConnection } from '../../../../src/app/utils/remarkable_cloud_connection.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { FakeApi, FakeCloud } from '../../../support/remarkable_cloud/fake_api.js'

const FOLDERS = ['/Papers', '/Books/Novels/Classics', '/Books/Essays', '/Articles']

/** A fake cloud with FOLDERS, a page's connection to it, and the store of its logs. */
function aCloud () {
  const cloud = new FakeCloud({ folders: FOLDERS })
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  return { cloud, store, connection: new RemarkableCloudConnection({ connect: options => FakeApi.connect({ ...options, cloud }), logger }) }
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

/** @returns {string} the id of the fake cloud's folder of that name; FOLDERS' names are all different */
const idOf = (cloud, name) => cloud.folders.find(folder => folder.name === name).id

/** @returns {object} what the folder picker reads of a TreeFolder */
const shown = ({ id, name, path, hasChildren }) => ({ id, name, path, hasChildren })

describe('ListManager', () => {
  beforeEach(async () => {
    BaseModel.useDatabase(await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() }))
  })

  afterEach(() => BaseModel.useDatabase(null))

  describe('.call', () => {
    test('gives the top-level folders when no parent is given, by name', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)

      const folders = await ListManager.call({ cloud: connection })

      expect(folders.map(shown)).toEqual([
        { id: idOf(cloud, 'Articles'), name: 'Articles', path: '/Articles', hasChildren: false },
        { id: idOf(cloud, 'Books'), name: 'Books', path: '/Books', hasChildren: true },
        { id: idOf(cloud, 'Papers'), name: 'Papers', path: '/Papers', hasChildren: false }
      ])
    })

    test("gives a folder's folders, by name, with their paths and whether they have folders", async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)

      const folders = await ListManager.call({ parentId: idOf(cloud, 'Books'), cloud: connection })

      expect(folders.map(shown)).toEqual([
        { id: idOf(cloud, 'Essays'), name: 'Essays', path: '/Books/Essays', hasChildren: false },
        { id: idOf(cloud, 'Novels'), name: 'Novels', path: '/Books/Novels', hasChildren: true }
      ])
    })

    test('gives no folders for a parent no folder has', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)

      expect(await ListManager.call({ parentId: 'missing-folder-fixture', cloud: connection })).toEqual([])
    })

    test('raises a NoAccountError when no account is connected', async () => {
      const { connection } = aCloud()

      expect(await rejectionOf(ListManager.call({ cloud: connection }))).toBeInstanceOf(NoAccountError)
    })

    test('raises the NetworkError when the cloud does not answer', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)
      cloud.goOffline()

      expect(await rejectionOf(ListManager.call({ cloud: connection }))).toBeInstanceOf(BaseApi.NetworkError)
    })

    test('raises the AccessLostError when the access is lost', async () => {
      const { cloud, connection } = aCloud()
      await connect(cloud)
      cloud.signOut()

      expect(await rejectionOf(ListManager.call({ cloud: connection }))).toBeInstanceOf(BaseApi.AccessLostError)
    })

    test('never logs a folder name or path', async () => {
      const { cloud, store, connection } = aCloud()
      await connect(cloud)

      await ListManager.call({ cloud: connection })
      await ListManager.call({ parentId: idOf(cloud, 'Books'), cloud: connection })
      cloud.goOffline()
      await rejectionOf(ListManager.call({ cloud: connection }))

      const lines = store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`).join('\n')
      expect(lines.length).toBeGreaterThan(0)
      ;['Papers', 'Books', 'Novels', 'Classics', 'Essays', 'Articles'].forEach(name => expect(lines).not.toContain(name))
    })
  })
})
