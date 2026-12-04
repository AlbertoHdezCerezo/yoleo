import { jest } from '@jest/globals'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { DocumentNode } from '../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import * as Operations from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import {
  answeringWith,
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
const IN_BOOKS = { id: 'f1f10000-0000-4000-8000-000000000007', type: 'document', name: 'Kept', parentId: BOOKS.id }
const GONE = { id: '0000dead-0000-4000-8000-000000000000', type: 'document', name: 'Gone', parentId: NOVELS.id }
const LIBRARY = [BOOKS, NOVELS, DUNE, OLD, INSIDE_OLD, TRASHED, IN_BOOKS]

// What a document needs, answering with `cloud.fetch`, and the store of its logs.
function dependenciesOf (cloud) {
  const { graphqlClient, logger, store } = webApiClients({ fetch: cloud.fetch })
  return { dependencies: { fileSystem: new WebApi.FileSystem({ graphqlClient, logger }), graphqlClient, logger }, store }
}

// The document `item` of the cloud's library, as YoLeo would hold it, and a folder of the same library.
function aDocumentOf (cloud, { id, name, parentId }) {
  const { dependencies, store } = dependenciesOf(cloud)
  const { graphqlClient, logger } = dependencies
  const inTrash = parentId === 'trash'
  const folderOf = (folder) => new WebApi.Folder({ id: folder.id, name: folder.name, parentId: folder.parentId, ...dependencies })
  return { document: new WebApi.Document({ id, name, folderId: inTrash ? null : parentId, inTrash, graphqlClient, logger }), folderOf, dependencies, store }
}

// The clients a document acts through, answering with `cloud.fetch`.
const clientsOf = (cloud) => {
  const { graphqlClient, logger } = dependenciesOf(cloud).dependencies
  return { graphqlClient, logger }
}

const logged = (store) => store.list().map(({ content }) => content)

// The variables of the request sent `index`-th.
const variablesSent = (cloud, index) => JSON.parse(cloud.requests[index].body)[0].variables

// The answer of an update to this document, with `change` made to it.
const updated = (change) => ({ data: { updateFiles: [{ __typename: 'Document', id: DUNE.id, name: DUNE.name, parentId: DUNE.parentId, ...change }] } })

// What `promise` settled with, once the clock has moved on through every wait it makes.
async function settle (promise) {
  const outcome = promise.then((value) => ({ value }), (error) => ({ error }))
  await jest.runAllTimersAsync()
  return outcome
}

// The specs every action shares: `act(document, held)` runs it on a document
// held as `aDocumentOf` gives it. `notFoundCause`: the cloud answered NOT_FOUND,
// rather than null to a read.
function behavesLikeADocumentAction (act, { notFoundCause = true } = {}) {
  describe('as every action', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] })
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    test('fails with a DocumentGoneError, changing nothing, for a document the cloud does not have (DM-10)', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const held = aDocumentOf(cloud, GONE)

      const { error } = await settle(act(held.document, held))

      expect(error).toBeInstanceOf(WebApi.DocumentGoneError)
      if (notFoundCause) expect(error.cause).toMatchObject({ name: 'WebApi.CloudRejectedError', code: 'NOT_FOUND' })
      expect(logged(held.store)).toContain(`document ${GONE.id}: not in the cloud`)
      expect(cloud.library).toEqual(LIBRARY)
    })

    test('leaves the document it was called on unchanged', async () => {
      const held = aDocumentOf(webCloudStub({ library: LIBRARY }), DUNE)

      await settle(act(held.document, held))

      expect(held.document).toMatchObject({ id: DUNE.id, name: 'Dune', folderId: NOVELS.id, inTrash: false })
    })

    test('logs ids only, never a document\'s or folder\'s name (SE-5, SH-6)', async () => {
      const held = aDocumentOf(webCloudStub({ library: LIBRARY }), DUNE)

      const { error } = await settle(act(held.document, held))

      expect(error).toBeUndefined()
      expect(logged(held.store).length).toBeGreaterThan(0)
      expect(JSON.stringify(logged(held.store))).not.toMatch(/Dune|Books|Novels/)
    })
  })
}

describe('Document', () => {
  describe('constructor', () => {
    test('keeps its id, name, folder and whether it is in the trash', () => {
      const { document } = aDocumentOf(webCloudStub(), DUNE)

      expect(document).toMatchObject({ id: DUNE.id, name: 'Dune', folderId: NOVELS.id, inTrash: false })
    })

    test('refuses an empty name', () => {
      expect(() => new WebApi.Document({ id: DUNE.id, name: '', folderId: null, inTrash: false, ...clientsOf(webCloudStub()) })).toThrow(WebApi.ArgumentError)
    })
  })

  describe('.name', () => {
    test('is WebApi.Document', () => {
      expect(WebApi.Document.name).toBe('WebApi.Document')
    })
  })

  describe('.fromNode', () => {
    test('is the document of a Document answer, in its folder', () => {
      const node = DocumentNode.fromGraphql(RECORDED_OPERATIONS.Document.response.data.document)
      const document = WebApi.Document.fromNode(node, clientsOf(webCloudStub()))

      expect(document).toBeInstanceOf(WebApi.Document)
      expect(document).toMatchObject({ id: node.id, name: node.name, folderId: node.parentId, inTrash: false })
    })

    test('is in the trash, without a folder, when its parent is "trash"', () => {
      const node = DocumentNode.fromGraphql(RECORDED_OPERATIONS.Document.answers.trashed.response.data.document)

      expect(WebApi.Document.fromNode(node, clientsOf(webCloudStub()))).toMatchObject({ id: node.id, folderId: null, inTrash: true })
    })

    test('is at the top level when its parent is null', () => {
      const node = DocumentNode.fromGraphql({ ...RECORDED_OPERATIONS.Document.response.data.document, parentId: null })

      expect(WebApi.Document.fromNode(node, clientsOf(webCloudStub()))).toMatchObject({ folderId: null, inTrash: false })
    })

    test('can act', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const node = DocumentNode.fromGraphql({ __typename: 'Document', id: DUNE.id, name: DUNE.name, parentId: DUNE.parentId })

      await WebApi.Document.fromNode(node, clientsOf(cloud)).rename('Dune (2021)')

      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)' })
    })
  })

  describe('#rename', () => {
    behavesLikeADocumentAction((document) => document.rename('Dune (2021)'))

    test('renames the document with RenameFile, in the cloud and in the document returned', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, store } = aDocumentOf(cloud, DUNE)

      const renamed = await document.rename('Dune (2021)')

      expect(renamed).toBeInstanceOf(WebApi.Document)
      expect(renamed).toMatchObject({ id: DUNE.id, name: 'Dune (2021)', folderId: NOVELS.id, inTrash: false })
      expect(JSON.parse(cloud.requests[0].body)).toEqual([{
        operationName: 'RenameFile',
        variables: { ids: [DUNE.id], input: { name: 'Dune (2021)' } },
        query: Operations.RenameFile.text
      }])
      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)' })
      expect(logged(store)).toContain(`renamed document ${DUNE.id}`)
    })

    test('returns a document that can act in turn', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, folderOf } = aDocumentOf(cloud, DUNE)

      const trashed = await (await (await document.rename('Dune (2021)')).moveTo(folderOf(BOOKS))).trash()

      expect(trashed).toMatchObject({ name: 'Dune (2021)', folderId: null, inTrash: true })
      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)', parentId: 'trash' })
    })

    test.each([
      ['empty', ''],
      ['only spaces', '   ']
    ])('refuses a name that is %s with an ArgumentError, sending nothing, and logs it', async (_, name) => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, store } = aDocumentOf(cloud, DUNE)

      await expect(document.rename(name)).rejects.toThrow(WebApi.ArgumentError)
      expect(cloud.requests).toEqual([])
      expect(logged(store)).toContain(`rename document ${DUNE.id}: the name is blank`)
    })

    test('renews the web session once when signed out, and renames', async () => {
      const cloud = webCloudStub({ signedIn: false, library: LIBRARY })

      expect(await aDocumentOf(cloud, DUNE).document.rename('Dune (2021)')).toMatchObject({ name: 'Dune (2021)' })
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test.each([
      ['another name', updated({ name: 'Other' })],
      ['another document', updated({ id: GONE.id, name: 'Dune (2021)' })],
      ['a folder', updated({ __typename: 'Folder', name: 'Dune (2021)' })],
      ['no document', { data: { updateFiles: [] } }]
    ])('fails with a ProtocolError when the answer has %s', async (_, result) => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'RenameFile', result)

      await expect(aDocumentOf(cloud, DUNE).document.rename('Dune (2021)')).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#moveTo', () => {
    behavesLikeADocumentAction((document, { folderOf }) => document.moveTo(folderOf(BOOKS)))

    test('moves the document into a folder still in the cloud, with MoveFiles', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, folderOf, store } = aDocumentOf(cloud, DUNE)

      const moved = await document.moveTo(folderOf(BOOKS))

      expect(moved).toMatchObject({ id: DUNE.id, name: 'Dune', folderId: BOOKS.id, inTrash: false })
      expect(operationsSent(cloud.requests)).toEqual(['Folders', 'MoveFiles'])
      expect(variablesSent(cloud, 1)).toEqual({ ids: [DUNE.id], input: { parent: BOOKS.id } })
      expect(cloud.library).toContainEqual({ ...DUNE, parentId: BOOKS.id })
      expect(logged(store)).toContain(`moved document ${DUNE.id} into ${BOOKS.id}`)
    })

    test('moves the document to the top level as "root", with no check first', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, dependencies } = aDocumentOf(cloud, DUNE)

      const moved = await document.moveTo(dependencies.fileSystem.topLevelFolder)

      expect(moved).toMatchObject({ folderId: null, inTrash: false })
      expect(operationsSent(cloud.requests)).toEqual(['MoveFiles'])
      expect(variablesSent(cloud, 0)).toEqual({ ids: [DUNE.id], input: { parent: 'root' } })
      expect(cloud.library).toContainEqual({ ...DUNE, parentId: null })
    })

    test('takes a parent of null in the answer as the top level too', async () => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'MoveFiles', updated({ parentId: null }))
      const { document, dependencies } = aDocumentOf(cloud, DUNE)

      expect(await document.moveTo(dependencies.fileSystem.topLevelFolder)).toMatchObject({ folderId: null })
    })

    test('moves the document out of the trash', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, folderOf } = aDocumentOf(cloud, TRASHED)

      expect(await document.moveTo(folderOf(BOOKS))).toMatchObject({ folderId: BOOKS.id, inTrash: false })
    })

    test.each([
      ['deleted', { id: 'f00d0000-0000-4000-8000-000000000009', name: 'Deleted', parentId: null }],
      ['in the trash', OLD],
      ['under a trashed folder', INSIDE_OLD]
    ])('fails with an ArgumentError, moving nothing, when the folder is %s', async (_, folder) => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, folderOf, store } = aDocumentOf(cloud, DUNE)

      await expect(document.moveTo(folderOf(folder))).rejects.toThrow(WebApi.ArgumentError)
      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
      expect(cloud.library).toContainEqual(DUNE)
      expect(logged(store)).toContain(`move document ${DUNE.id} into ${folder.id}: the folder is no longer in the cloud`)
    })

    test.each([
      ['another parent', updated({ parentId: NOVELS.id })],
      ['the trash as its parent', updated({ parentId: 'trash' })],
      ['two documents', { data: { updateFiles: [...updated({ parentId: BOOKS.id }).data.updateFiles, ...updated({ parentId: BOOKS.id }).data.updateFiles] } }]
    ])('fails with a ProtocolError when the answer has %s', async (_, result) => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'MoveFiles', result)
      const { document, folderOf } = aDocumentOf(cloud, DUNE)

      await expect(document.moveTo(folderOf(BOOKS))).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#trash', () => {
    behavesLikeADocumentAction((document) => document.trash())

    test('moves the document to the trash, with MoveFiles into "trash"', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, store } = aDocumentOf(cloud, DUNE)

      const trashed = await document.trash()

      expect(trashed).toMatchObject({ id: DUNE.id, name: 'Dune', folderId: null, inTrash: true })
      expect(operationsSent(cloud.requests)).toEqual(['MoveFiles'])
      expect(variablesSent(cloud, 0)).toEqual({ ids: [DUNE.id], input: { parent: 'trash' } })
      expect(cloud.library).toContainEqual({ ...DUNE, parentId: 'trash' })
      expect(logged(store)).toContain(`moved document ${DUNE.id} to the trash`)
    })

    test('fails with a ProtocolError when the answer is not in the trash', async () => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'MoveFiles', updated({ parentId: NOVELS.id }))

      await expect(aDocumentOf(cloud, DUNE).document.trash()).rejects.toThrow(WebApi.ProtocolError)
    })
  })

  describe('#delete', () => {
    behavesLikeADocumentAction((document) => document.delete(), { notFoundCause: false })

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] })
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    test('deletes a document in a folder: trashes it, deletes it, and reads back until it is gone', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { document, store } = aDocumentOf(cloud, DUNE)
      const start = Date.now()

      const { value, error } = await settle(document.delete())

      expect(error).toBeUndefined()
      expect(value).toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual(['Document', 'MoveFiles', 'DeleteFilesRecursively', 'Document'])
      expect(variablesSent(cloud, 2)).toEqual({ ids: [DUNE.id] })
      expect(Date.now() - start).toBe(1000)
      expect(cloud.library.map(({ id }) => id)).not.toContain(DUNE.id)
      expect(logged(store)).toEqual(expect.arrayContaining([
        `moved document ${DUNE.id} to the trash`,
        `deleted document ${DUNE.id} (confirmed after 1 read)`
      ]))
    })

    test('deletes a document already in the trash without moving it', async () => {
      const cloud = webCloudStub({ library: LIBRARY })

      const { error } = await settle(aDocumentOf(cloud, TRASHED).document.delete())

      expect(error).toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual(['Document', 'DeleteFilesRecursively', 'Document'])
      expect(cloud.library.map(({ id }) => id)).not.toContain(TRASHED.id)
    })

    test('trusts the read back, not where the document it was called on thought it was', async () => {
      const cloud = webCloudStub({ library: [...LIBRARY.filter((item) => item !== DUNE), { ...DUNE, parentId: 'trash' }] })

      await settle(aDocumentOf(cloud, DUNE).document.delete())

      expect(operationsSent(cloud.requests)).toEqual(['Document', 'DeleteFilesRecursively', 'Document'])
    })

    test('keeps reading back, after 1 then 2 seconds, while the deleted document is still answered', async () => {
      const cloud = webCloudStub({ library: LIBRARY, lagging: 'read' })
      const { document, store } = aDocumentOf(cloud, TRASHED)
      const start = Date.now()

      const { error } = await settle(document.delete())

      expect(error).toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual(['Document', 'DeleteFilesRecursively', 'Document', 'Document'])
      expect(Date.now() - start).toBe(3000)
      expect(logged(store)).toContain(`deleted document ${TRASHED.id} (confirmed after 2 reads)`)
    })

    test('deletes again, once, when the document is still there after reading back three times', async () => {
      const cloud = webCloudStub({ library: LIBRARY, lagging: 'delete' })
      const { document, store } = aDocumentOf(cloud, TRASHED)
      const start = Date.now()

      const { error } = await settle(document.delete())

      expect(error).toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual([
        'Document', 'DeleteFilesRecursively', 'Document', 'Document', 'Document', 'DeleteFilesRecursively', 'Document'
      ])
      expect(Date.now() - start).toBe(1000 + 2000 + 4000 + 1000)
      expect(cloud.library.map(({ id }) => id)).not.toContain(TRASHED.id)
      expect(logged(store)).toContain(`deleted document ${TRASHED.id} (confirmed after 4 reads)`)
    })

    test('fails with a NetworkError when the document is still there after the second attempt, left in the trash', async () => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'DeleteFilesRecursively', { data: { deleteFilesRecursively: 1 } })
      const { document, store } = aDocumentOf(cloud, DUNE)

      const { error } = await settle(document.delete())

      expect(error).toBeInstanceOf(WebApi.NetworkError)
      expect(error.retryable).toBe(true)
      expect(operationsSent(cloud.requests).filter((name) => name === 'DeleteFilesRecursively')).toHaveLength(2)
      expect(operationsSent(cloud.requests).filter((name) => name === 'Document')).toHaveLength(1 + 3 + 3)
      expect(cloud.library).toContainEqual({ ...DUNE, parentId: 'trash' })
      expect(logged(store)).toContain(`delete document ${DUNE.id}: still there after 2 attempts`)
    })

    test('fails with a DocumentGoneError, writing nothing, for a folder\'s id: the folder and its contents stay', async () => {
      const cloud = webCloudStub({ library: LIBRARY })
      const { error } = await settle(aDocumentOf(cloud, { ...BOOKS, type: 'document' }).document.delete())

      expect(error).toBeInstanceOf(WebApi.DocumentGoneError)
      expect(operationsSent(cloud.requests)).toEqual(['Document'])
      expect(cloud.library).toEqual(LIBRARY)
    })

    test('fails with a ProtocolError when the delete answers something other than a count', async () => {
      const cloud = answeringWith(webCloudStub({ library: LIBRARY }), 'DeleteFilesRecursively', { data: { deleteFilesRecursively: '1' } })

      const { error } = await settle(aDocumentOf(cloud, TRASHED).document.delete())

      expect(error).toBeInstanceOf(WebApi.ProtocolError)
    })

    test('renews the web session once when signed out, and deletes', async () => {
      const cloud = webCloudStub({ signedIn: false, library: LIBRARY })

      const { error } = await settle(aDocumentOf(cloud, TRASHED).document.delete())

      expect(error).toBeUndefined()
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
      expect(cloud.library.map(({ id }) => id)).not.toContain(TRASHED.id)
    })
  })
})
