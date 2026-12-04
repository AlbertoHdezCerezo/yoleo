import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import * as Operations from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import {
  answeringWith,
  LOGIN_URL,
  operationsSent,
  webApiClients,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const NOVELS = { id: 'c0440000-0000-4000-8000-000000000002', type: 'folder', name: 'Novels', parentId: BOOKS.id }
const DUNE = { id: '9f1c0d2e-0000-4000-8000-000000000003', type: 'document', name: 'Dune', parentId: NOVELS.id }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }
const TRASHED = { id: 'adad0000-0000-4000-8000-000000000006', type: 'document', name: 'Trashed', parentId: 'trash' }
const LIBRARY = [BOOKS, NOVELS, DUNE, OLD, INSIDE_OLD, TRASHED]

// A file system answering with `cloud.fetch`, and the store of its logs.
function aFileSystemOf (cloud) {
  const { graphqlClient, logger, store } = webApiClients({ fetch: cloud.fetch })
  return { fileSystem: new WebApi.FileSystem({ graphqlClient, logger }), store }
}

// Everything logged, as one text.
const loggedText = (store) => JSON.stringify(store.list().map(({ content, context }) => ({ content, context })))

describe('FileSystem', () => {
  describe('.name', () => {
    test('is WebApi.FileSystem', () => {
      expect(WebApi.FileSystem.name).toBe('WebApi.FileSystem')
    })
  })

  describe('#topLevelFolder', () => {
    test('is the top level as a WebApi.Folder: id root, named My files, without a parent', () => {
      const { fileSystem } = aFileSystemOf(webCloudStub())

      expect(fileSystem.topLevelFolder).toBeInstanceOf(WebApi.Folder)
      expect(fileSystem.topLevelFolder).toMatchObject({ id: 'root', name: 'My files', parentId: null })
    })
  })

  describe('#listFolders', () => {
    test('is every folder outside the trash, nested ones too, as WebApi.Folder', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      const folders = await fileSystem.listFolders()

      expect(folders).toHaveLength(2)
      folders.forEach((folder) => expect(folder).toBeInstanceOf(WebApi.Folder))
      expect(folders).toEqual([
        expect.objectContaining({ id: BOOKS.id, name: 'Books', parentId: null }),
        expect.objectContaining({ id: NOVELS.id, name: 'Novels', parentId: BOOKS.id })
      ])
    })

    test('leaves out folders in the trash and under a trashed folder', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      const ids = (await fileSystem.listFolders()).map(({ id }) => id)

      expect(ids).not.toContain(OLD.id)
      expect(ids).not.toContain(INSIDE_OLD.id)
    })

    test('lists folders whose parents form a cycle, which the API does not prevent, as outside the trash', async () => {
      const LOOP_A = { id: 'aaaa0000-0000-4000-8000-000000000007', type: 'folder', name: 'Loop A', parentId: 'bbbb0000-0000-4000-8000-000000000008' }
      const LOOP_B = { id: 'bbbb0000-0000-4000-8000-000000000008', type: 'folder', name: 'Loop B', parentId: LOOP_A.id }
      const SELF = { id: 'cccc0000-0000-4000-8000-000000000009', type: 'folder', name: 'Self', parentId: 'cccc0000-0000-4000-8000-000000000009' }
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: [...LIBRARY, LOOP_A, LOOP_B, SELF] }))

      const ids = (await fileSystem.listFolders()).map(({ id }) => id)

      expect(ids).toEqual([BOOKS.id, NOVELS.id, LOOP_A.id, LOOP_B.id, SELF.id])
    })

    test('reads every page, 100 folders at a time, and logs the count', async () => {
      const library = Array.from({ length: 150 }, (_, n) => ({ id: `folder-${n}`, type: 'folder', name: `Folder ${n}`, parentId: null }))
      const cloud = webCloudStub({ library })
      const { fileSystem, store } = aFileSystemOf(cloud)

      expect(await fileSystem.listFolders()).toHaveLength(150)
      expect(cloud.requests.map(({ body }) => JSON.parse(body)[0].variables)).toEqual([
        { limit: 100, offset: 0 },
        { limit: 100, offset: 100 }
      ])
      expect(store.list().map(({ content }) => content)).toContain('listed 150 folders in 2 requests')
    })

    test('sends only the Folders query (SH-6)', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      await aFileSystemOf(cloud).fileSystem.listFolders()

      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
      expect(JSON.parse(cloud.requests[0].body)[0].query).toBe(Operations.Folders.text)
    })

    test('neither returns nor logs a document or a folder name (SH-6, SE-5)', async () => {
      const { fileSystem, store } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      const folders = await fileSystem.listFolders()

      expect(JSON.stringify(folders)).not.toContain(DUNE.name)
      expect(loggedText(store)).not.toMatch(/Dune|Books|Novels|Trashed/)
    })

    test('renews the web session when signed out, and lists the folders', async () => {
      const cloud = webCloudStub({ signedIn: false, library: LIBRARY })

      expect(await aFileSystemOf(cloud).fileSystem.listFolders()).toHaveLength(2)
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test('fails with a ProtocolError when the answer has no list of folders', async () => {
      const cloud = answeringWith(webCloudStub(), 'Folders', { data: { folders: null } })

      await expect(aFileSystemOf(cloud).fileSystem.listFolders()).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#findFolderByPath', () => {
    test('is the folder at the path, among the folders outside the trash', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findFolderByPath('/Books/Novels')).toMatchObject({ id: NOVELS.id })
      expect(await fileSystem.findFolderByPath('/Old')).toBeNull()
    })
  })

  describe('#findDocumentById', () => {
    test('is the document, as a WebApi.Document in its folder', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      const document = await fileSystem.findDocumentById(DUNE.id)

      expect(document).toBeInstanceOf(WebApi.Document)
      expect(document).toMatchObject({ id: DUNE.id, name: 'Dune', folderId: NOVELS.id, inTrash: false })
    })

    test('is a document that can act, in the same library', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const document = await aFileSystemOf(cloud).fileSystem.findDocumentById(DUNE.id)

      await document.rename('Dune (2021)')

      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)' })
    })

    test('finds a document in the trash, without a folder', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findDocumentById(TRASHED.id)).toMatchObject({ folderId: null, inTrash: true })
    })

    test('sends only the Document query', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      await aFileSystemOf(cloud).fileSystem.findDocumentById(DUNE.id)

      expect(JSON.parse(cloud.requests[0].body)).toEqual([
        { operationName: 'Document', variables: { id: DUNE.id }, query: Operations.Document.text }
      ])
    })

    test('is null for an id the cloud does not know, and logs it by id (DM-10)', async () => {
      const { fileSystem, store } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findDocumentById('0000dead-0000-4000-8000-000000000000')).toBeNull()
      expect(store.list().map(({ content }) => content))
        .toContain('document 0000dead-0000-4000-8000-000000000000: not in the cloud')
    })

    test('is null for a folder\'s id, which the web API answers the same way', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findDocumentById(BOOKS.id)).toBeNull()
    })

    test('renews the web session when signed out instead of returning null, though the answer has document null', async () => {
      const cloud = webCloudStub({ signedIn: false, library: LIBRARY })

      expect(await aFileSystemOf(cloud).fileSystem.findDocumentById(DUNE.id)).toMatchObject({ id: DUNE.id })
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test('fails with an AccessLostError, not null, when the web session cannot be renewed', async () => {
      const cloud = webCloudStub({ signedIn: false, login: 'signed-out', library: LIBRARY })

      await expect(aFileSystemOf(cloud).fileSystem.findDocumentById(DUNE.id)).rejects.toThrow(WebApi.AccessLostError)
    })

    test('fails with a ProtocolError when the answer has no document', async () => {
      const cloud = answeringWith(webCloudStub(), 'Document', { data: {} })

      await expect(aFileSystemOf(cloud).fileSystem.findDocumentById(DUNE.id)).rejects.toThrow(WebApi.ProtocolError)
    })
  })
})
