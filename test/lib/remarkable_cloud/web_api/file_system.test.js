import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import * as Operations from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import {
  answeringWith,
  GRAPHQL_URL,
  graphqlAnswer,
  LOGIN_URL,
  operationsSent,
  RECORDED_OPERATIONS,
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

// The ids of the Document operations sent, request by request.
const documentIdsSent = (requests) => requests
  .filter(({ url }) => url === GRAPHQL_URL)
  .map(({ body }) => JSON.parse(body).map(({ variables }) => variables.id))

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

    test('reads every page, 100 folders at a time', async () => {
      const library = Array.from({ length: 150 }, (_, n) => ({ id: `folder-${n}`, type: 'folder', name: `Folder ${n}`, parentId: null }))
      const cloud = webCloudStub({ library })
      const { fileSystem } = aFileSystemOf(cloud)

      expect(await fileSystem.listFolders()).toHaveLength(150)
      expect(cloud.requests.map(({ body }) => JSON.parse(body)[0].variables)).toEqual([
        { limit: 100, offset: 0 },
        { limit: 100, offset: 100 }
      ])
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

    describe('when the listing lags behind a folder created through it', () => {
      test('lists the new folder, logging no name (SE-5, SH-6)', async () => {
        const cloud = webCloudStub({ library: LIBRARY, listingLag: Infinity })
        const { fileSystem, store } = aFileSystemOf(cloud)
        const papers = await fileSystem.topLevelFolder.createFolder('Papers')

        const folders = await fileSystem.listFolders()

        expect(folders.map(({ id }) => id)).toEqual([BOOKS.id, NOVELS.id, papers.id])
        expect(folders[2]).toBeInstanceOf(WebApi.Folder)
        expect(folders[2]).toMatchObject({ name: 'Papers', parentId: null })
        expect(loggedText(store)).not.toMatch(/Papers/)
      })

      test('lists it once, when the listing shows it too', async () => {
        const cloud = webCloudStub({ library: LIBRARY, listingLag: 1 })
        const { fileSystem } = aFileSystemOf(cloud)
        const papers = await fileSystem.topLevelFolder.createFolder('Papers')

        await fileSystem.listFolders()
        const ids = (await fileSystem.listFolders()).map(({ id }) => id)

        expect(ids.filter((id) => id === papers.id)).toHaveLength(1)
      })

      test('leaves it out once the listing shows it in the trash', async () => {
        const cloud = webCloudStub({ library: LIBRARY, listingLag: 1 })
        const { fileSystem } = aFileSystemOf(cloud)
        const papers = await fileSystem.topLevelFolder.createFolder('Papers')
        await fileSystem.listFolders()

        cloud.library.find(({ id }) => id === papers.id).parentId = 'trash'

        expect((await fileSystem.listFolders()).map(({ id }) => id)).not.toContain(papers.id)
      })

      test('does not list a folder created through another file system', async () => {
        const cloud = webCloudStub({ library: LIBRARY, listingLag: Infinity })
        const papers = await aFileSystemOf(cloud).fileSystem.topLevelFolder.createFolder('Papers')

        expect((await aFileSystemOf(cloud).fileSystem.listFolders()).map(({ id }) => id)).not.toContain(papers.id)
      })
    })
  })

  describe('#rememberCreatedFolder', () => {
    test('lists the folder, until the listing shows it, without a request of its own', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { graphqlClient, logger } = webApiClients({ fetch: cloud.fetch })
      const fileSystem = new WebApi.FileSystem({ graphqlClient, logger })
      const papers = new WebApi.Folder({ id: 'dada0000-0000-4000-8000-00000000000a', name: 'Papers', parentId: BOOKS.id, fileSystem, graphqlClient, logger })

      fileSystem.rememberCreatedFolder(papers)

      expect(cloud.requests).toEqual([])
      expect((await fileSystem.listFolders()).map(({ id }) => id)).toEqual([BOOKS.id, NOVELS.id, papers.id])
    })
  })

  describe('#findFolderByPath', () => {
    test('is the folder at the path, among the folders outside the trash', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findFolderByPath('/Books/Novels')).toMatchObject({ id: NOVELS.id })
      expect(await fileSystem.findFolderByPath('/Old')).toBeNull()
    })

    test('finds a folder created through it that the listing does not show yet', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY, listingLag: Infinity }))
      const papers = await (await fileSystem.findFolderByPath('/Books')).createFolder('Papers')

      expect(await fileSystem.findFolderByPath('/Books/Papers')).toMatchObject({ id: papers.id })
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

    test('is null for an id the cloud does not know (DM-10)', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: LIBRARY }))

      expect(await fileSystem.findDocumentById('0000dead-0000-4000-8000-000000000000')).toBeNull()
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

  describe('#findDocumentsByIds', () => {
    const DUNE_MESSIAH = { id: '9f1c0d2e-0000-4000-8000-00000000000a', type: 'document', name: 'Dune Messiah', parentId: BOOKS.id }
    const EMMA = { id: '9f1c0d2e-0000-4000-8000-00000000000b', type: 'document', name: 'Emma', parentId: null }
    const KNOWN = [DUNE, DUNE_MESSIAH, EMMA]
    const GONE_ID = '0000dead-0000-4000-8000-000000000000'

    // A library of `count` documents at the top level.
    const manyDocuments = (count) => Array.from({ length: count }, (_, n) => (
      { id: `d0c00000-0000-4000-8000-${String(n).padStart(12, '0')}`, type: 'document', name: `Document ${n}`, parentId: null }
    ))

    test('is each document as it is now, renamed, moved or trashed on another device, as WebApi.Document', async () => {
      const cloud = webCloudStub({ library: [...LIBRARY, DUNE_MESSIAH, EMMA] })
      const { fileSystem } = aFileSystemOf(cloud)
      const changes = { [DUNE.id]: { name: 'Dune (2021)' }, [DUNE_MESSIAH.id]: { parentId: NOVELS.id }, [EMMA.id]: { parentId: 'trash' } }
      cloud.library.forEach((item) => Object.assign(item, changes[item.id]))

      const documents = await fileSystem.findDocumentsByIds(KNOWN.map(({ id }) => id))

      documents.forEach((document) => expect(document).toBeInstanceOf(WebApi.Document))
      expect(documents).toEqual([
        expect.objectContaining({ id: DUNE.id, name: 'Dune (2021)', folderId: NOVELS.id, inTrash: false }),
        expect.objectContaining({ id: DUNE_MESSIAH.id, name: 'Dune Messiah', folderId: NOVELS.id, inTrash: false }),
        expect.objectContaining({ id: EMMA.id, name: 'Emma', folderId: null, inTrash: true })
      ])
    })

    test('is null in its place for a deleted id and for a folder\'s id (DM-10)', async () => {
      const { fileSystem } = aFileSystemOf(webCloudStub({ library: [...LIBRARY, EMMA] }))

      const documents = await fileSystem.findDocumentsByIds([GONE_ID, DUNE.id, BOOKS.id, EMMA.id])

      expect(documents.map((document) => document?.id ?? null)).toEqual([null, DUNE.id, null, EMMA.id])
    })

    test('is documents that can act, in the same library', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const [document] = await aFileSystemOf(cloud).fileSystem.findDocumentsByIds([DUNE.id])

      await document.rename('Dune (2021)')

      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)' })
    })

    test('reads 25 documents per request at most, one request after another', async () => {
      const library = manyDocuments(60)
      const cloud = webCloudStub({ library })

      const documents = await aFileSystemOf(cloud).fileSystem.findDocumentsByIds(library.map(({ id }) => id))

      expect(documents.map(({ id }) => id)).toEqual(library.map(({ id }) => id))
      expect(documentIdsSent(cloud.requests).map((ids) => ids.length)).toEqual([25, 25, 10])
      expect(WebApi.FileSystem.DOCUMENTS_PER_REQUEST).toBe(25)
    })

    test('is an empty list, without a request, for no ids', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      expect(await aFileSystemOf(cloud).fileSystem.findDocumentsByIds([])).toEqual([])
      expect(cloud.requests).toEqual([])
    })

    test('asks for an id given twice once, and returns it in both places', async () => {
      const cloud = webCloudStub({ library: [...LIBRARY, EMMA] })

      const documents = await aFileSystemOf(cloud).fileSystem.findDocumentsByIds([DUNE.id, EMMA.id, DUNE.id])

      expect(documents.map(({ id }) => id)).toEqual([DUNE.id, EMMA.id, DUNE.id])
      expect(documentIdsSent(cloud.requests)).toEqual([[DUNE.id, EMMA.id]])
    })

    test('asks only for the given ids, and neither returns nor logs another document of the library (SH-6)', async () => {
      const cloud = webCloudStub({ library: [...LIBRARY, DUNE_MESSIAH, EMMA] })
      const { fileSystem, store } = aFileSystemOf(cloud)

      const documents = await fileSystem.findDocumentsByIds([EMMA.id])

      expect(operationsSent(cloud.requests)).toEqual(['Document'])
      expect(documentIdsSent(cloud.requests)).toEqual([[EMMA.id]])
      expect(JSON.stringify(documents)).not.toMatch(/Dune|Trashed/)
      expect(loggedText(store)).not.toMatch(/Dune|Trashed/)
    })

    test('logs neither an id nor a name (SE-5, SH-6)', async () => {
      const library = manyDocuments(30)
      const { fileSystem, store } = aFileSystemOf(webCloudStub({ library }))

      await fileSystem.findDocumentsByIds([...library.map(({ id }) => id), GONE_ID, BOOKS.id])

      expect(loggedText(store)).not.toMatch(/d0c00000|0000dead|Document \d/)
    })

    test('renews the web session when signed out in the middle, and sends that request again', async () => {
      const library = manyDocuments(60)
      const cloud = webCloudStub({ library })
      let graphqlRequests = 0
      // The second request finds the web session expired, as the stub's recorded signed-out Document.
      const expiring = {
        ...cloud,
        fetch: async (url, init) => {
          if (url === GRAPHQL_URL) graphqlRequests += 1
          if (graphqlRequests !== 2 || url !== GRAPHQL_URL) return cloud.fetch(url, init)

          cloud.requests.push({ url, ...init })
          return graphqlAnswer(...JSON.parse(init.body).map(() => RECORDED_OPERATIONS.Document.signedOutResponse))
        }
      }

      const documents = await aFileSystemOf(expiring).fileSystem.findDocumentsByIds(library.map(({ id }) => id))

      expect(documents.map(({ id }) => id)).toEqual(library.map(({ id }) => id))
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
      const sent = documentIdsSent(cloud.requests)
      expect(sent.map((ids) => ids.length)).toEqual([25, 25, 25, 10])
      expect(sent[2]).toEqual(sent[1])
    })

    test('fails with an AccessLostError, not nulls, when still signed out after renewing', async () => {
      const cloud = webCloudStub({ signedIn: false, login: 'renews-without-signing-in', library: LIBRARY })

      await expect(aFileSystemOf(cloud).fileSystem.findDocumentsByIds([DUNE.id])).rejects.toThrow(WebApi.AccessLostError)
    })

    test('fails with a ProtocolError when an answer has no document', async () => {
      const cloud = answeringWith(webCloudStub(), 'Document', { data: {} })

      await expect(aFileSystemOf(cloud).fileSystem.findDocumentsByIds([DUNE.id])).rejects.toThrow(WebApi.ProtocolError)
    })
  })
})
