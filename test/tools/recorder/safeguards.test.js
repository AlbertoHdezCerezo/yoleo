import { jest } from '@jest/globals'
import { settled } from '../../support/fake_timers.js'
import { WebApi } from '../../../src/lib/remarkable_cloud/web_api/web_api.js'
import {
  FolderSnapshot,
  RecordingWorkspace,
  SafeguardError,
  WriteGuard,
  accountFingerprint,
  findTestFolder,
  validateIsTheRecordedAccount
} from '../../../tools/recorder/safeguards.js'
import { FAKE_USER, GRAPHQL_URL, answeringWith, answeringWithResponses, memoryLogger, operationsSent, webApiClients, webCloudStub } from '../../support/remarkable_cloud/web_cloud_stub.js'

const TEST_FOLDER = { id: '11111111-0000-4000-8000-000000000001', type: 'folder', name: 'YoLeo-test', parentId: null }
const WORKSPACE = { id: '11111111-0000-4000-8000-000000000002', type: 'folder', name: 'Recording', parentId: TEST_FOLDER.id }
const PRIVATE = { id: '22222222-0000-4000-8000-000000000001', type: 'folder', name: 'Private', parentId: null }
const PRIVATE_INNER = { id: '22222222-0000-4000-8000-000000000002', type: 'folder', name: 'Inner', parentId: PRIVATE.id }
const PRIVATE_DOCUMENT = { id: '22222222-0000-4000-8000-000000000003', type: 'document', name: 'Diary', parentId: PRIVATE.id }

const LIBRARY = [TEST_FOLDER, WORKSPACE, PRIVATE, PRIVATE_INNER, PRIVATE_DOCUMENT]

const aPdf = () => new File(['%PDF-1.4 made up for the test'], 'test.pdf', { type: 'application/pdf' })

const connectedTo = async (cloud) => WebApi.connect({ logger: memoryLogger().logger, fetch: cloud.fetch })
const folderNamed = async (account, id) => (await account.fileSystem.listFolders()).find((folder) => folder.id === id)

describe('accountFingerprint', () => {
  test('is the SHA-256 of the id, in hex', async () => {
    expect(await accountFingerprint('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('validateIsTheRecordedAccount', () => {
  test('passes for the account the fingerprint was taken from', async () => {
    const account = await connectedTo(webCloudStub())

    await expect(validateIsTheRecordedAccount(account, await accountFingerprint(FAKE_USER.sub))).resolves.toBeUndefined()
  })

  test('stops another account', async () => {
    const account = await connectedTo(webCloudStub())

    await expect(validateIsTheRecordedAccount(account, await accountFingerprint('auth0|another'))).rejects.toThrow(SafeguardError)
  })

  test('stops when there is no fingerprint', async () => {
    const account = await connectedTo(webCloudStub())

    await expect(validateIsTheRecordedAccount(account, undefined)).rejects.toThrow(SafeguardError)
  })
})

describe('findTestFolder', () => {
  test('is the top-level YoLeo-test folder', async () => {
    const account = await connectedTo(webCloudStub({ library: LIBRARY }))

    expect((await findTestFolder(account.fileSystem)).id).toBe(TEST_FOLDER.id)
  })

  test.each([
    ['there is none', [PRIVATE]],
    ['there are two', [TEST_FOLDER, { ...TEST_FOLDER, id: '11111111-0000-4000-8000-000000000009' }]]
  ])('stops when %s', async (_, library) => {
    const account = await connectedTo(webCloudStub({ library }))

    await expect(findTestFolder(account.fileSystem)).rejects.toThrow(SafeguardError)
  })
})

describe('FolderSnapshot', () => {
  describe('.take', () => {
    test('reads folders only', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const account = await connectedTo(cloud)
      await FolderSnapshot.take(account.fileSystem, TEST_FOLDER.id)

      expect(operationsSent(cloud.requests)).toEqual(['User', 'Folders'])
    })
  })

  describe('#validateIsUnchangedSince', () => {
    const snapshotsAround = async (change) => {
      const cloud = webCloudStub({ library: LIBRARY })
      const account = await connectedTo(cloud)
      const before = await FolderSnapshot.take(account.fileSystem, TEST_FOLDER.id)
      change(cloud.library)
      return { before, after: await FolderSnapshot.take(account.fileSystem, TEST_FOLDER.id) }
    }
    const itemWithId = (library, id) => library.find((item) => item.id === id)

    test.each([
      ['nothing changed', () => {}],
      ['a folder inside YoLeo-test was added', (library) => library.push({ id: 'n1', type: 'folder', name: 'New', parentId: WORKSPACE.id })],
      ['a folder inside YoLeo-test was renamed', (library) => { itemWithId(library, WORKSPACE.id).name = 'Renamed' }],
      ['a document outside changed', (library) => { itemWithId(library, PRIVATE_DOCUMENT.id).name = 'Renamed' }]
    ])('passes when %s', async (_, change) => {
      const { before, after } = await snapshotsAround(change)

      expect(() => after.validateIsUnchangedSince(before)).not.toThrow()
    })

    test.each([
      ['a folder outside was renamed', (library) => { itemWithId(library, PRIVATE_INNER.id).name = 'Renamed' }],
      ['a folder outside was moved', (library) => { itemWithId(library, PRIVATE_INNER.id).parentId = null }],
      ['a folder outside was trashed', (library) => { itemWithId(library, PRIVATE_INNER.id).parentId = 'trash' }],
      ['a folder was added outside', (library) => library.push({ id: 'n1', type: 'folder', name: 'New', parentId: null })]
    ])('stops when %s', async (_, change) => {
      const { before, after } = await snapshotsAround(change)

      expect(() => after.validateIsUnchangedSince(before)).toThrow(SafeguardError)
    })
  })
})

describe('WriteGuard', () => {
  const aGuardedRun = async () => {
    const cloud = answeringWithResponses(webCloudStub({ library: LIBRARY }))
    const guard = new WriteGuard({ fetch: cloud.fetch, workspaceId: WORKSPACE.id })
    const account = await connectedTo({ fetch: guard.fetch })
    return { cloud, guard, account, workspace: await folderNamed(account, WORKSPACE.id) }
  }
  const graphql = (guard, operationName, variables) => guard.fetch(GRAPHQL_URL, { method: 'POST', body: JSON.stringify([{ operationName, variables, query: '…' }]) })

  describe('#fetch', () => {
    test('lets a run read folders, and write and read inside its workspace', async () => {
      const { guard, account, workspace } = await aGuardedRun()

      const folder = await workspace.createFolder('Inside')
      const document = await folder.upload(aPdf(), { name: 'Recorded' })
      const renamed = await (await account.fileSystem.findDocumentById(document.id)).rename('Renamed')
      const moved = await renamed.moveTo(workspace)
      await (await moved.trash()).delete()

      expect(guard.refusals).toBe(0)
    })

    test('calls fetch unbound, as the browser\'s fetch refuses any other `this`', async () => {
      const cloud = answeringWithResponses(webCloudStub())
      const guard = new WriteGuard({
        fetch: function (url, init) {
          if (this !== undefined) throw new TypeError('Illegal invocation')
          return cloud.fetch(url, init)
        },
        workspaceId: WORKSPACE.id
      })

      await expect(connectedTo({ fetch: guard.fetch })).resolves.toBeDefined()
    })

    test.each([
      ['a folder at the top level', (guard, account) => account.fileSystem.topLevelFolder.createFolder('Outside')],
      ['a folder in another folder', (guard) => graphql(guard, 'CreateFolder', { input: { name: 'x', parentId: PRIVATE.id } })],
      ['a read of a document the run did not create', (guard) => graphql(guard, 'Document', { id: PRIVATE_DOCUMENT.id })],
      ['a rename of an item the run did not create', (guard) => graphql(guard, 'RenameFile', { ids: [PRIVATE_DOCUMENT.id], input: { name: 'x' } })],
      ['a rename of the workspace', (guard) => graphql(guard, 'RenameFile', { ids: [WORKSPACE.id], input: { name: 'x' } })],
      ['a move into another folder', (guard) => graphql(guard, 'MoveFiles', { ids: [WORKSPACE.id], input: { parent: PRIVATE.id } })],
      ['a delete of an item the run did not create', (guard) => graphql(guard, 'DeleteFilesRecursively', { ids: [PRIVATE.id] })],
      ['an operation off the allowlist', (guard) => graphql(guard, 'FolderItems', { id: PRIVATE.id })],
      ['a request to another host', (guard) => guard.fetch('https://example.org/')]
    ])('refuses %s, without sending it', async (_, act) => {
      const { cloud, guard, account } = await aGuardedRun()
      const sent = cloud.requests.length

      await expect(act(guard, account)).rejects.toThrow()

      expect(guard.refusals).toBe(1)
      expect(cloud.requests).toHaveLength(sent)
    })
  })

  describe('#createdIds', () => {
    test('stays as it was after an answer that is not JSON, which the library reports itself', async () => {
      const stub = webCloudStub({ library: LIBRARY })
      const cloud = answeringWithResponses({ ...stub, fetch: async (url, init) => (url === GRAPHQL_URL ? { status: 200, url, text: async () => '<html></html>' } : stub.fetch(url, init)) })
      const guard = new WriteGuard({ fetch: cloud.fetch, workspaceId: WORKSPACE.id })

      await expect(connectedTo({ fetch: guard.fetch })).rejects.toThrow(WebApi.ProtocolError)
      expect(guard.createdIds).toEqual([])
    })

    test('holds the folders and documents the run created', async () => {
      const { guard, workspace } = await aGuardedRun()
      const folder = await workspace.createFolder('Inside')
      const document = await workspace.upload(aPdf(), { name: 'Recorded' })

      expect(guard.createdIds).toEqual([folder.id, document.id])
    })
  })
})

describe('RecordingWorkspace', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
  afterEach(() => jest.useRealTimers())

  // The stub, leaving the folders with these ids out of the first `times` listings, as a lagging cloud does.
  const lagging = (cloud, { times }) => {
    let listings = 0
    const fetch = async (url, init) => {
      const answered = await cloud.fetch(url, init)
      if (url !== GRAPHQL_URL || !init.body.includes('"Folders"')) return answered
      listings += 1
      if (listings > times) return answered
      const [answer] = JSON.parse(await answered.text())
      const known = LIBRARY.map(({ id }) => id)
      answer.data.folders.nodes = answer.data.folders.nodes.filter(({ id }) => known.includes(id))
      return { ...answered, text: async () => JSON.stringify([answer]) }
    }
    return { ...cloud, fetch }
  }

  describe('.create', () => {
    test('creates a folder inside YoLeo-test, named after the scenario', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })
      const account = await settled(connectedTo(cloud))
      const testFolder = await settled(folderNamed(account, TEST_FOLDER.id))

      const workspace = await settled(RecordingWorkspace.create({ testFolder, graphqlClient, scenarioName: 'connect' }))

      expect(cloud.library.find(({ id }) => id === workspace.id)).toMatchObject({ parentId: TEST_FOLDER.id })
      expect(workspace.path).toMatch(/^\/YoLeo-test\/Recording connect /)
    })

    test('waits until the cloud lists the new folder', async () => {
      const stub = webCloudStub({ library: LIBRARY })
      const cloud = lagging(stub, { times: 3 })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })
      const account = await settled(connectedTo(cloud))
      const testFolder = await settled(folderNamed(account, TEST_FOLDER.id))

      await expect(settled(RecordingWorkspace.create({ testFolder, graphqlClient, scenarioName: 'connect' }))).resolves.toBeInstanceOf(RecordingWorkspace)
    })

    test('stops when the cloud still does not list it after half a minute', async () => {
      const stub = webCloudStub({ library: LIBRARY })
      const cloud = lagging(stub, { times: 100 })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })
      const account = await settled(connectedTo(cloud))
      const testFolder = await settled(folderNamed(account, TEST_FOLDER.id))

      await expect(settled(RecordingWorkspace.create({ testFolder, graphqlClient, scenarioName: 'connect' }))).rejects.toThrow(SafeguardError)
    })
  })

  describe('.trashLeftovers', () => {
    test('moves to the trash only the workspaces earlier runs left inside YoLeo-test', async () => {
      const leftover = { id: '11111111-0000-4000-8000-000000000003', type: 'folder', name: 'Recording rename 2026-12-07T09:42:13.358Z', parentId: TEST_FOLDER.id }
      const lookalike = { id: '22222222-0000-4000-8000-000000000009', type: 'folder', name: 'Recording elsewhere', parentId: PRIVATE.id }
      const cloud = webCloudStub({ library: [...LIBRARY, leftover, lookalike] })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })
      const account = await settled(connectedTo(cloud))
      const testFolder = await settled(folderNamed(account, TEST_FOLDER.id))

      expect(await settled(RecordingWorkspace.trashLeftovers({ testFolder, fileSystem: account.fileSystem, graphqlClient }))).toBe(1)
      expect(cloud.library.find(({ id }) => id === leftover.id).parentId).toBe('trash')
      expect(cloud.library.find(({ id }) => id === lookalike.id).parentId).toBe(PRIVATE.id)
      expect(cloud.library.find(({ id }) => id === WORKSPACE.id).parentId).toBe(TEST_FOLDER.id)
    })
  })

  describe('#remove', () => {
    // A workspace holding a folder and a document the run created, and a trashed document it created.
    const aWorkspaceWithARun = async (cloud) => {
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })
      const account = await settled(connectedTo(cloud))
      const workspace = new RecordingWorkspace(WORKSPACE.id, WORKSPACE.name)
      const workspaceFolder = await settled(folderNamed(account, WORKSPACE.id))
      const folder = await settled(workspaceFolder.createFolder('Inside'))
      const kept = await settled(folder.upload(aPdf(), { name: 'Kept' }))
      const trashed = await settled(workspaceFolder.upload(aPdf(), { name: 'Trashed' }))
      await settled(trashed.trash())
      return { workspace, fileSystem: account.fileSystem, graphqlClient, createdIds: [folder.id, kept.id, trashed.id] }
    }

    test('deletes the workspace and everything the run created, the trash included', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { workspace, ...clients } = await aWorkspaceWithARun(cloud)

      await settled(workspace.remove(clients))

      expect(cloud.library).toEqual([TEST_FOLDER, PRIVATE, PRIVATE_INNER, PRIVATE_DOCUMENT])
    })

    test('deletes again when deleting the workspace missed it', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { workspace, ...clients } = await aWorkspaceWithARun(cloud)
      const fetch = cloud.fetch
      let missed = false
      cloud.fetch = async (url, init) => {
        if (!missed && init?.body?.includes(`"ids":["${WORKSPACE.id}"]`) && init.body.includes('DeleteFilesRecursively')) {
          missed = true
          cloud.lagging = 'delete'
        }
        return fetch(url, init)
      }
      const { graphqlClient } = webApiClients({ fetch: (url, init) => cloud.fetch(url, init) })

      await settled(workspace.remove({ ...clients, graphqlClient }))

      expect(cloud.library.map(({ id }) => id)).not.toContain(WORKSPACE.id)
    })

    test('stops when the workspace is still there after three attempts', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { workspace, fileSystem, createdIds } = await aWorkspaceWithARun(cloud)
      const neverDeleting = answeringWith(cloud, 'DeleteFilesRecursively', { data: { deleteFilesRecursively: 0 } })
      const { graphqlClient } = webApiClients({ fetch: neverDeleting.fetch })

      await expect(settled(workspace.remove({ fileSystem, graphqlClient, createdIds }))).rejects.toThrow(SafeguardError)
    })
  })
})
