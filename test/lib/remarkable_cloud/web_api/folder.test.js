import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { OperationsRegistry } from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { FolderNode } from '../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import {
  answeringWith,
  operationsSent,
  RECORDED_OPERATIONS,
  webApiClients,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }

// What a folder needs, answering with `cloud.fetch`, and the store of its logs.
function dependenciesOf (cloud) {
  const { graphqlClient, logger, store } = webApiClients({ fetch: cloud.fetch })
  return { dependencies: { fileSystem: new WebApi.FileSystem({ graphqlClient, logger }), graphqlClient, logger }, store }
}

// The folder `item` of the cloud's library, as YoLeo would hold it.
function aFolderOf (cloud, { id, name, parentId }) {
  const { dependencies, store } = dependenciesOf(cloud)
  return { folder: new WebApi.Folder({ id, name, parentId, ...dependencies }), store }
}

describe('Folder', () => {
  describe('constructor', () => {
    test('keeps its id, name and parent', () => {
      const { folder } = aFolderOf(webCloudStub(), BOOKS)

      expect(folder).toMatchObject({ id: BOOKS.id, name: 'Books', parentId: null })
    })

    test('refuses an empty name', () => {
      const { dependencies } = dependenciesOf(webCloudStub())

      expect(() => new WebApi.Folder({ id: BOOKS.id, name: '', parentId: null, ...dependencies })).toThrow(WebApi.ArgumentError)
    })
  })

  describe('.name', () => {
    test('is WebApi.Folder', () => {
      expect(WebApi.Folder.name).toBe('WebApi.Folder')
    })
  })

  describe('.fromNode', () => {
    test('is the folder of a Folders answer', () => {
      const node = FolderNode.fromGraphql(RECORDED_OPERATIONS.Folders.response.data.folders.nodes[0])
      const folder = WebApi.Folder.fromNode(node, dependenciesOf(webCloudStub()).dependencies)

      expect(folder).toBeInstanceOf(WebApi.Folder)
      expect(folder).toMatchObject({ id: node.id, name: node.name, parentId: node.parentId })
    })

    test.each([
      ['"root", as CreateFolder echoes it', 'root'],
      ['null, as reads give it', null]
    ])('puts a folder whose parent is %s at the top level', (_, parentId) => {
      const node = FolderNode.fromGraphql({ ...RECORDED_OPERATIONS.CreateFolder.response.data.createFolder, parentId })

      expect(WebApi.Folder.fromNode(node, dependenciesOf(webCloudStub()).dependencies).parentId).toBeNull()
    })
  })

  describe('#createFolder', () => {
    test('creates a folder at the top level, as "root", with no check first', async () => {
      const cloud = webCloudStub()
      const { dependencies } = dependenciesOf(cloud)

      const books = await dependencies.fileSystem.topLevelFolder.createFolder('Books')

      expect(books).toBeInstanceOf(WebApi.Folder)
      expect(books).toMatchObject({ name: 'Books', parentId: null })
      expect(operationsSent(cloud.requests)).toEqual(['CreateFolder'])
      expect(JSON.parse(cloud.requests[0].body)).toEqual([{
        operationName: 'CreateFolder',
        variables: { input: { name: 'Books', parentId: 'root' } },
        query: OperationsRegistry.CREATE_FOLDER.text
      }])
      expect(cloud.library).toEqual([{ id: books.id, type: 'folder', name: 'Books', parentId: null }])
    })

    test('creates a folder inside this one, once it is among the folders', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder, store } = aFolderOf(cloud, BOOKS)

      const novels = await folder.createFolder('Novels')

      expect(novels).toMatchObject({ name: 'Novels', parentId: BOOKS.id })
      expect(operationsSent(cloud.requests)).toEqual(['Folders', 'CreateFolder'])
      expect(cloud.library).toContainEqual({ id: novels.id, type: 'folder', name: 'Novels', parentId: BOOKS.id })
      expect(store.list().map(({ content }) => content)).toContain(`created folder ${novels.id} inside ${BOOKS.id}`)
    })

    test('the new folder can create a folder in turn', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const novels = await aFolderOf(cloud, BOOKS).folder.createFolder('Novels')

      expect(await novels.createFolder('Classics')).toMatchObject({ name: 'Classics', parentId: novels.id })
    })

    test.each([
      ['empty', ''],
      ['only spaces', '   ']
    ])('refuses a name that is %s with an ArgumentError, sending nothing, and logs it', async (_, name) => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder, store } = aFolderOf(cloud, BOOKS)

      await expect(folder.createFolder(name)).rejects.toThrow(WebApi.ArgumentError)
      expect(cloud.requests).toEqual([])
      expect(store.list().map(({ content }) => content)).toContain(`create folder inside ${BOOKS.id}: the name is blank`)
    })

    test.each([
      ['deleted', { id: 'f00d0000-0000-4000-8000-000000000009', name: 'Gone', parentId: null }],
      ['in the trash', OLD],
      ['under a trashed folder', INSIDE_OLD]
    ])('fails with an ArgumentError, creating nothing, when this folder is %s', async (_, item) => {
      const cloud = webCloudStub({ library: [BOOKS, OLD, INSIDE_OLD] })
      const { folder, store } = aFolderOf(cloud, item)

      await expect(folder.createFolder('Novels')).rejects.toThrow(WebApi.ArgumentError)
      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
      expect(cloud.library).toHaveLength(3)
      expect(store.list().map(({ content }) => content))
        .toContain(`create folder inside ${item.id}: the folder is no longer in the cloud`)
    })

    test.each([
      ['another name', { name: 'Other' }],
      ['another parent', { parentId: 'root' }],
      ['no folder', null]
    ])('fails with a ProtocolError when the answer has %s', async (_, change) => {
      const created = change && { ...RECORDED_OPERATIONS.CreateFolder.response.data.createFolder, name: 'Novels', parentId: BOOKS.id, ...change }
      const cloud = answeringWith(webCloudStub({ library: [BOOKS] }), 'CreateFolder', { data: { createFolder: created } })

      await expect(aFolderOf(cloud, BOOKS).folder.createFolder('Novels')).rejects.toThrow(WebApi.ProtocolError)
    })

    test('logs ids only, never a folder name (SE-5, SH-6)', async () => {
      const { folder, store } = aFolderOf(webCloudStub({ library: [BOOKS] }), BOOKS)

      await folder.createFolder('Novels')

      expect(JSON.stringify(store.list().map(({ content }) => content))).not.toMatch(/Books|Novels/)
    })
  })
})
