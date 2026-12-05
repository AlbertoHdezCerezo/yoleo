import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { behavesLikeAnApi } from './behaves_like_an_api.js'
import { FakeApi, FakeCloud } from './fake_api.js'
import { memoryLogger } from './web_cloud_stub.js'

// The members no ticket has needed yet (see docs/design/remarkable-cloud.md, "FakeApi").
behavesLikeAnApi(FakeApi, {
  pending: [
    'FileSystem#findDocumentById',
    'FileSystem#findDocumentsByIds',
    'Document#rename',
    'Document#moveTo',
    'Document#trash',
    'Document#delete'
  ]
})

const { logger } = memoryLogger()

const aPdf = (text = '%PDF-1.7') => new Blob([text], { type: 'application/pdf' })

const connect = (cloud) => FakeApi.connect({ logger, cloud })

// Every call that reaches the cloud: what it is, the member `failNext` names
// to fail it, and the call, from a cloud and an account signed in to it.
const CALLS = [
  ['FakeApi.connect', 'FakeApi.connect', (cloud) => connect(cloud)],
  ['Account#checkConnectivity', 'Account#checkConnectivity', (cloud, account) => account.checkConnectivity()],
  ['FileSystem#listFolders', 'FileSystem#listFolders', (cloud, account) => account.fileSystem.listFolders()],
  ['FileSystem#findFolderByPath', 'FileSystem#listFolders', (cloud, account) => account.fileSystem.findFolderByPath('/YoLeo')],
  ['Folder#createFolder', 'Folder#createFolder', (cloud, account) => account.fileSystem.topLevelFolder.createFolder('Books')],
  ['Folder#upload', 'Folder#upload', (cloud, account) => account.fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune' })]
]

describe('FakeApi', () => {
  describe('.connect', () => {
    test('signed in, answers the account of the cloud', async () => {
      const cloud = new FakeCloud({ email: 'someone@example.com' })

      const account = await connect(cloud)

      expect(account).toBeInstanceOf(FakeApi.Account)
      expect(account.email).toBe('someone@example.com')
      expect(account.id).toBe(cloud.accountId)
      expect(account.fileSystem).toBeInstanceOf(FakeApi.FileSystem)
    })

    test('answers the same account id on every connection', async () => {
      const cloud = new FakeCloud()

      expect((await connect(cloud)).id).toBe((await connect(cloud)).id)
    })

    test('signed out, throws AccessLostError with reason signed-out', async () => {
      const cloud = new FakeCloud()
      cloud.signOut()

      await expect(connect(cloud)).rejects.toThrow(FakeApi.AccessLostError)
      await expect(connect(cloud)).rejects.toMatchObject({ reason: 'signed-out' })
    })
  })
})

describe('FakeApi.Account', () => {
  describe('#checkConnectivity', () => {
    test('resolves while the cloud answers', async () => {
      const account = await connect(new FakeCloud())

      await expect(account.checkConnectivity()).resolves.toBeUndefined()
    })
  })
})

describe('FakeApi.FileSystem', () => {
  describe('#topLevelFolder', () => {
    test('is a folder with no parent', async () => {
      const { fileSystem } = await connect(new FakeCloud())

      expect(fileSystem.topLevelFolder).toBeInstanceOf(FakeApi.Folder)
      expect(fileSystem.topLevelFolder.parentId).toBeNull()
    })
  })

  describe('#listFolders', () => {
    test('answers every folder the cloud was given, as FakeApi folders', async () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo/Books', '/Notes'] })
      const { fileSystem } = await connect(cloud)

      const folders = await fileSystem.listFolders()

      expect(folders.every((folder) => folder instanceof FakeApi.Folder)).toBe(true)
      expect(folders.map(({ id, name, parentId }) => ({ id, name, parentId }))).toEqual(cloud.folders)
    })
  })

  describe('#findFolderByPath', () => {
    test('finds a folder the cloud was given', async () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo/Books'] })
      const { fileSystem } = await connect(cloud)

      const folder = await fileSystem.findFolderByPath('/YoLeo/Books')

      expect(folder.id).toBe(cloud.folders.find(({ name }) => name === 'Books').id)
    })

    test('answers null for a folder the cloud does not have', async () => {
      const { fileSystem } = await connect(new FakeCloud({ folders: ['/YoLeo'] }))

      expect(await fileSystem.findFolderByPath('/YoLeo/Books')).toBeNull()
    })
  })
})

describe('FakeApi.Folder', () => {
  describe('#createFolder', () => {
    test('inside a folder, adds one to cloud.folders and answers it', async () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const yoleo = await (await connect(cloud)).fileSystem.findFolderByPath('/YoLeo')

      const books = await yoleo.createFolder('Books')

      expect(books).toBeInstanceOf(FakeApi.Folder)
      expect(cloud.folders).toContainEqual({ id: books.id, name: 'Books', parentId: yoleo.id })
      expect(await (await connect(cloud)).fileSystem.findFolderByPath('/YoLeo/Books')).toMatchObject({ id: books.id })
    })

    test('at the top level, adds one with no parent', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)

      const books = await fileSystem.topLevelFolder.createFolder('Books')

      expect(books.parentId).toBeNull()
      expect(cloud.folders).toEqual([{ id: books.id, name: 'Books', parentId: null }])
    })

    test('with an empty name, throws ArgumentError and adds nothing', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)

      await expect(fileSystem.topLevelFolder.createFolder('')).rejects.toThrow(BaseApi.ArgumentError)
      expect(cloud.folders).toEqual([])
    })
  })

  describe('#upload', () => {
    test('adds a document with its name, folder and file, and answers it', async () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const yoleo = await (await connect(cloud)).fileSystem.findFolderByPath('/YoLeo')
      const file = aPdf()

      const document = await yoleo.upload(file, { name: 'Dune' })

      expect(document).toBeInstanceOf(FakeApi.Document)
      expect(document).toMatchObject({ name: 'Dune', folderId: yoleo.id, inTrash: false })
      expect(cloud.documents).toEqual([{ id: document.id, name: 'Dune', folderId: yoleo.id, file }])
    })

    test('at the top level, adds a document with no folder', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)

      const document = await fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune' })

      expect(document.folderId).toBeNull()
      expect(cloud.documents[0].folderId).toBeNull()
    })

    test('without a name, names the document after the file, without its extension', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)

      const document = await fileSystem.topLevelFolder.upload(new File(['%PDF-1.7'], 'Dune.pdf', { type: 'application/pdf' }))

      expect(document.name).toBe('Dune')
    })

    test('calls onProgress with 0.5, then 1', async () => {
      const { fileSystem } = await connect(new FakeCloud())
      const progress = []

      await fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune', onProgress: (fraction) => progress.push(fraction) })

      expect(progress).toEqual([0.5, 1])
    })

    test('a file over cloud.maxFileSize throws FileTooLargeError and adds nothing', async () => {
      const cloud = new FakeCloud({ maxFileSize: 4 })
      const { fileSystem } = await connect(cloud)

      await expect(fileSystem.topLevelFolder.upload(aPdf('12345'), { name: 'Dune' })).rejects.toThrow(FakeApi.FileTooLargeError)
      expect(cloud.documents).toEqual([])
    })

    test('a file of exactly cloud.maxFileSize is added', async () => {
      const cloud = new FakeCloud({ maxFileSize: 4 })
      const { fileSystem } = await connect(cloud)

      await fileSystem.topLevelFolder.upload(aPdf('1234'), { name: 'Dune' })

      expect(cloud.documents).toHaveLength(1)
    })

    test('with an empty name, throws ArgumentError and adds nothing', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)

      await expect(fileSystem.topLevelFolder.upload(aPdf(), { name: '' })).rejects.toThrow(BaseApi.ArgumentError)
      expect(cloud.documents).toEqual([])
    })
  })
})

describe('FakeCloud', () => {
  describe('constructor', () => {
    test('creates each path level by level, sharing the levels paths have in common', () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo/Books', '/YoLeo/Notes'] })

      const [yoleo, books, notes] = cloud.folders
      expect(yoleo).toEqual({ id: expect.any(String), name: 'YoLeo', parentId: null })
      expect(books).toEqual({ id: expect.any(String), name: 'Books', parentId: yoleo.id })
      expect(notes).toEqual({ id: expect.any(String), name: 'Notes', parentId: yoleo.id })
      expect(cloud.folders).toHaveLength(3)
    })

    test('by default, is empty, with a made-up e-mail address and a 100 MiB limit', () => {
      const cloud = new FakeCloud()

      expect(cloud.folders).toEqual([])
      expect(cloud.documents).toEqual([])
      expect(cloud.email).toBe('reader@example.com')
      expect(cloud.maxFileSize).toBe(100 * 1024 * 1024)
    })
  })

  describe('#folders', () => {
    test('is a copy: changing it changes nothing in the cloud', () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })

      cloud.folders.pop()

      expect(cloud.folders).toHaveLength(1)
    })
  })

  describe('#documents', () => {
    test('is a copy: changing it changes nothing in the cloud', async () => {
      const cloud = new FakeCloud()
      await (await connect(cloud)).fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune' })

      cloud.documents.pop()

      expect(cloud.documents).toHaveLength(1)
    })
  })

  describe('#failNext', () => {
    test.each(CALLS)('%s (failing %s) throws the error once; the next call works', async (_, member, call) => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const account = await connect(cloud)
      const error = new FakeApi.NetworkError('the cloud did not answer')
      cloud.failNext(member, error)

      await expect(call(cloud, account)).rejects.toBe(error)
      await expect(call(cloud, account)).resolves.not.toThrow()
    })

    test('two errors queued for a member come out in order', async () => {
      const cloud = new FakeCloud()
      const first = new FakeApi.NetworkError('the cloud did not answer')
      const second = new FakeApi.CloudRejectedError('the cloud said no')
      const folder = (await connect(cloud)).fileSystem.topLevelFolder
      cloud.failNext('Folder#createFolder', first)
      cloud.failNext('Folder#createFolder', second)

      await expect(folder.createFolder('Books')).rejects.toBe(first)
      await expect(folder.createFolder('Books')).rejects.toBe(second)
      await expect(folder.createFolder('Books')).resolves.toBeInstanceOf(FakeApi.Folder)
    })

    test('an error queued for one member leaves the others answering', async () => {
      const cloud = new FakeCloud()
      const account = await connect(cloud)
      const error = new FakeApi.NetworkError('the cloud did not answer')
      cloud.failNext('Folder#upload', error)

      await expect(account.checkConnectivity()).resolves.toBeUndefined()
      await expect(account.fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune' })).rejects.toBe(error)
    })

    test('a failed upload adds no document', async () => {
      const cloud = new FakeCloud()
      const { fileSystem } = await connect(cloud)
      cloud.failNext('Folder#upload', new FakeApi.NetworkError('the cloud did not answer'))

      await expect(fileSystem.topLevelFolder.upload(aPdf(), { name: 'Dune' })).rejects.toThrow(FakeApi.NetworkError)
      expect(cloud.documents).toEqual([])
    })
  })

  describe('#goOffline', () => {
    test.each(CALLS)('%s throws NetworkError', async (_, __, call) => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const account = await connect(cloud)

      cloud.goOffline()

      await expect(call(cloud, account)).rejects.toThrow(FakeApi.NetworkError)
    })

    test('leaves a queued error for when the cloud is back', async () => {
      const cloud = new FakeCloud()
      const account = await connect(cloud)
      const error = new FakeApi.ProtocolError('an answer YoLeo does not understand')
      cloud.failNext('Account#checkConnectivity', error)
      cloud.goOffline()

      await expect(account.checkConnectivity()).rejects.toThrow(FakeApi.NetworkError)
      cloud.goOnline()
      await expect(account.checkConnectivity()).rejects.toBe(error)
    })
  })

  describe('#goOnline', () => {
    test.each(CALLS)('%s answers again', async (_, __, call) => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const account = await connect(cloud)
      cloud.goOffline()

      cloud.goOnline()

      await expect(call(cloud, account)).resolves.not.toThrow()
    })
  })

  describe('#signOut', () => {
    test.each(CALLS)('%s throws AccessLostError with reason signed-out', async (_, __, call) => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const account = await connect(cloud)

      cloud.signOut()

      await expect(call(cloud, account)).rejects.toThrow(FakeApi.AccessLostError)
      await expect(call(cloud, account)).rejects.toMatchObject({ reason: 'signed-out' })
    })

    test('offline, throws NetworkError: a cloud out of reach cannot say it is signed out', async () => {
      const cloud = new FakeCloud()
      const account = await connect(cloud)
      cloud.signOut()
      cloud.goOffline()

      await expect(account.checkConnectivity()).rejects.toThrow(FakeApi.NetworkError)
    })
  })

  describe('#signIn', () => {
    test.each(CALLS)('%s answers again', async (_, __, call) => {
      const cloud = new FakeCloud({ folders: ['/YoLeo'] })
      const account = await connect(cloud)
      cloud.signOut()

      cloud.signIn()

      await expect(call(cloud, account)).resolves.not.toThrow()
    })
  })
})
