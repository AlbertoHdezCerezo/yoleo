import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import * as Operations from '../../../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'
import { FolderNode } from '../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import {
  answer,
  answeringStorageWith,
  answeringWith,
  GRAPHQL_URL,
  graphqlAnswer,
  LOGIN_URL,
  operationsSent,
  RECORDED_OPERATIONS,
  STORAGE_ADDRESS_PREFIX,
  UNAUTHENTICATED,
  webApiClients,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'
import { levelsLogged } from '../../../support/logging.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }

// What a folder needs, answering with `cloud.fetch`, and the store of its logs.
function dependenciesOf (cloud, { timeoutMs } = {}) {
  const { graphqlClient, logger, store } = webApiClients({ fetch: cloud.fetch, timeoutMs })
  return { dependencies: { fileSystem: new WebApi.FileSystem({ graphqlClient, logger }), graphqlClient, logger }, store }
}

// The folder `item` of the cloud's library, as YoLeo would hold it.
function aFolderOf (cloud, { id, name, parentId }, options) {
  const { dependencies, store } = dependenciesOf(cloud, options)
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
        query: Operations.CreateFolder.text
      }])
      expect(cloud.library).toEqual([{ id: books.id, type: 'folder', name: 'Books', parentId: null }])
    })

    test('creates a folder inside this one, once it is among the folders', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder } = aFolderOf(cloud, BOOKS)

      const novels = await folder.createFolder('Novels')

      expect(novels).toMatchObject({ name: 'Novels', parentId: BOOKS.id })
      expect(operationsSent(cloud.requests)).toEqual(['Folders', 'CreateFolder'])
      expect(cloud.library).toContainEqual({ id: novels.id, type: 'folder', name: 'Novels', parentId: BOOKS.id })
    })

    test('the new folder can create a folder in turn', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const novels = await aFolderOf(cloud, BOOKS).folder.createFolder('Novels')

      expect(await novels.createFolder('Classics')).toMatchObject({ name: 'Classics', parentId: novels.id })
    })

    test('the new folder can create a folder in turn before the listing shows it', async () => {
      const cloud = webCloudStub({ library: [BOOKS], listingLag: Infinity })
      const novels = await aFolderOf(cloud, BOOKS).folder.createFolder('Novels')

      expect(await novels.createFolder('Classics')).toMatchObject({ name: 'Classics', parentId: novels.id })
      expect(cloud.library).toContainEqual(expect.objectContaining({ name: 'Classics', parentId: novels.id }))
    })

    test.each([
      ['empty', ''],
      ['only spaces', '   ']
    ])('refuses a name that is %s with an ArgumentError, sending nothing, and logs it', async (_, name) => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder, store } = aFolderOf(cloud, BOOKS)

      await expect(folder.createFolder(name)).rejects.toThrow(WebApi.ArgumentError)
      expect(cloud.requests).toEqual([])
      expect(levelsLogged(store)).toEqual(['warn'])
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
      expect(levelsLogged(store)).toContain('warn')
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

  describe('#upload', () => {
    const PDF_BYTES = '%PDF-1.7 fixture'
    const EPUB_BYTES = 'PK\x03\x04 fixture'
    const aPdf = (name = 'Dune.pdf') => new File([PDF_BYTES], name, { type: 'application/pdf' })
    const anEpub = (name = 'Dune.epub') => new File([EPUB_BYTES], name, { type: 'application/epub+zip' })

    // `file`, reporting `size` bytes without holding them, for the size limit.
    const sized = (file, size) => Object.defineProperty(file, 'size', { value: size })

    // The input of the operation `operationName` sent to the cloud.
    const inputOf = (cloud, operationName) => cloud.requests
      .filter(({ url }) => url === GRAPHQL_URL)
      .map(({ body }) => JSON.parse(body)[0])
      .find((operation) => operation.operationName === operationName)
      .variables.input

    // The PUTs sent to storage.
    const putsOf = (cloud) => cloud.requests.filter(({ method }) => method === 'PUT')

    // The cloud, signed out when `operationName` is first sent, as when the web session runs out mid-upload.
    const signingOutAt = (cloud, operationName) => {
      let signedOut = false
      const fetch = async (url, init) => {
        if (signedOut || url !== GRAPHQL_URL || JSON.parse(init.body)[0].operationName !== operationName) return cloud.fetch(url, init)

        signedOut = true
        cloud.requests.push({ url, ...init })
        return graphqlAnswer(UNAUTHENTICATED)
      }
      return { ...cloud, fetch }
    }

    test.each([
      ['a PDF into a folder', aPdf, BOOKS, 'pdf'],
      ['an EPUB into a folder', anEpub, BOOKS, 'epub'],
      ['a PDF at the top level', aPdf, { id: 'root', name: 'My files', parentId: null }, 'pdf']
    ])('sends %s, and returns the new document', async (_, aFile, item, extension) => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder } = aFolderOf(cloud, item)
      const folderId = item.id === 'root' ? null : item.id

      const document = await folder.upload(aFile(), { name: 'Dune' })

      expect(document).toBeInstanceOf(WebApi.Document)
      expect(document).toMatchObject({ name: 'Dune', folderId, inTrash: false })
      expect(cloud.library).toContainEqual({ id: document.id, type: 'document', name: 'Dune', parentId: folderId })
      expect(inputOf(cloud, 'CompleteUpload')).toMatchObject({ fileName: `Dune.${extension}`, parentId: item.id })
    })

    test('sends into a folder just created, before the listing shows it', async () => {
      const cloud = webCloudStub({ listingLag: Infinity })
      const { dependencies } = dependenciesOf(cloud)
      const papers = await dependencies.fileSystem.topLevelFolder.createFolder('Papers')

      const document = await papers.upload(aPdf())

      expect(cloud.library).toContainEqual({ id: document.id, type: 'document', name: 'Dune', parentId: papers.id })
    })

    test('returns a document that can act', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const document = await aFolderOf(cloud, BOOKS).folder.upload(aPdf())

      await document.rename('Dune (2021)')

      expect(cloud.library).toContainEqual({ id: document.id, type: 'document', name: 'Dune (2021)', parentId: BOOKS.id })
    })

    test('checks the folder, then asks for an address, sends the file and completes, in that order', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })

      await aFolderOf(cloud, BOOKS).folder.upload(aPdf())

      expect(cloud.requests.map(({ method, body }) => method === 'PUT' ? 'PUT' : JSON.parse(body)[0].operationName))
        .toEqual(['Folders', 'GenerateUploadUrl', 'PUT', 'CompleteUpload'])
    })

    test('asks for an address for the file\'s type and size, and PUTs its bytes there with them, without credentials', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const file = aPdf()

      await aFolderOf(cloud, BOOKS).folder.upload(file)

      const { uploadUrl } = [...cloud.uploads.values()][0]
      expect(inputOf(cloud, 'GenerateUploadUrl')).toEqual({ contentType: 'application/pdf', contentLength: file.size })
      const put = putsOf(cloud)[0]
      expect(put).toMatchObject({ url: uploadUrl, method: 'PUT', credentials: 'omit', headers: { 'content-type': 'application/pdf' } })
      expect(await put.body.text()).toBe(PDF_BYTES)
    })

    test('names the document after the file without its extension, unless given a name', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })

      const document = await aFolderOf(cloud, BOOKS).folder.upload(aPdf('Dune.v2.pdf'))

      expect(document.name).toBe('Dune.v2')
      expect(inputOf(cloud, 'CompleteUpload').fileName).toBe('Dune.v2.pdf')
    })

    test.each([
      ['a blank name', aPdf(), { name: '   ' }],
      ['a file named only by its extension, and no name', aPdf('.pdf'), {}],
      ['a file without a name, and no name', new Blob([PDF_BYTES], { type: 'application/pdf' }), {}],
      ['a file that is not a PDF or an EPUB', new File(['plain text'], 'Dune.txt', { type: 'text/plain' }), {}],
      ['a file without a type', new File([PDF_BYTES], 'Dune.pdf'), {}],
      ['an empty file', new File([], 'Dune.pdf', { type: 'application/pdf' }), {}],
      ['a PDF that does not start with %PDF-', new File(['PK\x03\x04 fixture'], 'Dune.pdf', { type: 'application/pdf' }), {}],
      ['an EPUB that does not start with a ZIP header', new File([PDF_BYTES], 'Dune.epub', { type: 'application/epub+zip' }), {}]
    ])('refuses %s with an ArgumentError, sending nothing', async (_, file, options) => {
      const cloud = webCloudStub({ library: [BOOKS] })

      await expect(aFolderOf(cloud, BOOKS).folder.upload(file, options)).rejects.toThrow(WebApi.ArgumentError)
      expect(cloud.requests).toEqual([])
    })

    test('accepts a file of exactly the size limit', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })

      await aFolderOf(cloud, BOOKS).folder.upload(sized(aPdf(), WebApi.FILE_SIZE_LIMIT))

      expect(inputOf(cloud, 'GenerateUploadUrl').contentLength).toBe(WebApi.FILE_SIZE_LIMIT)
    })

    test('refuses a file one byte over the limit with a FileTooLargeError, with its size and the limit, sending nothing', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder, store } = aFolderOf(cloud, BOOKS)
      const size = WebApi.FILE_SIZE_LIMIT + 1

      await expect(folder.upload(sized(aPdf(), size)))
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.FileTooLargeError', size, limit: WebApi.FILE_SIZE_LIMIT }))
      expect(cloud.requests).toEqual([])
      expect(levelsLogged(store)).toContain('warn')
    })

    test.each([
      ['deleted', { id: 'f00d0000-0000-4000-8000-000000000009', name: 'Gone', parentId: null }],
      ['in the trash', OLD],
      ['under a trashed folder', INSIDE_OLD]
    ])('fails with an ArgumentError, sending no file, when this folder is %s', async (_, item) => {
      const cloud = webCloudStub({ library: [BOOKS, OLD, INSIDE_OLD] })
      const { folder, store } = aFolderOf(cloud, item)

      await expect(folder.upload(aPdf())).rejects.toThrow(WebApi.ArgumentError)
      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
      expect(levelsLogged(store)).toContain('warn')
    })

    test.each([
      ['another host', 'https://storage.example.com/rm-client-file-imports-stub/uploads%2Fx'],
      ['plain HTTP', 'http://storage.googleapis.com/rm-client-file-imports-stub/uploads%2Fx'],
      ['no address', 'not an address']
    ])('fails with a ProtocolError, sending no file, when storage is on %s', async (_, uploadUrl) => {
      const recorded = RECORDED_OPERATIONS.GenerateUploadUrl.response.data.generateUploadUrl
      const cloud = answeringWith(webCloudStub({ library: [BOOKS] }), 'GenerateUploadUrl', { data: { generateUploadUrl: { ...recorded, uploadUrl } } })

      await expect(aFolderOf(cloud, BOOKS).folder.upload(aPdf())).rejects.toThrow(WebApi.ProtocolError)
      expect(putsOf(cloud)).toEqual([])
    })

    test('reports 0 before the file is sent, and 1 once the document is made', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const reported = []

      await aFolderOf(cloud, BOOKS).folder.upload(aPdf(), {
        onProgress: (fraction) => reported.push([fraction, putsOf(cloud).length, operationsSent(cloud.requests).at(-1)])
      })

      expect(reported).toEqual([[0, 0, 'GenerateUploadUrl'], [1, 1, 'CompleteUpload']])
    })

    test.each([
      ['HTTP 503', async () => answer({ status: 503 }), WebApi.NetworkError],
      ['HTTP 403, as an expired address', async () => answer({ status: 403 }), WebApi.NetworkError],
      ['no answer', async () => { throw new TypeError('Failed to fetch') }, WebApi.NetworkError],
      ['HTTP 400', async () => answer({ status: 400 }), WebApi.ProtocolError]
    ])('fails when storage answers %s, making no document', async (_, answerTheStorage, Kind) => {
      const cloud = answeringStorageWith(webCloudStub({ library: [BOOKS] }), answerTheStorage)

      await expect(aFolderOf(cloud, BOOKS).folder.upload(aPdf())).rejects.toThrow(Kind)
      expect(operationsSent(cloud.requests)).not.toContain('CompleteUpload')
      expect(cloud.library).toEqual([BOOKS])
    })

    test('gives the PUT its own timeout, longer than the other requests\'', async () => {
      const stub = webCloudStub({ library: [BOOKS] })
      const answerLate = (url, init) => new Promise((resolve) => setTimeout(() => resolve(stub.fetch(url, init)), 200))
      const cloud = answeringStorageWith(stub, answerLate)

      const document = await aFolderOf(cloud, BOOKS, { timeoutMs: 100 }).folder.upload(aPdf())

      expect(stub.library).toContainEqual(expect.objectContaining({ id: document.id }))
    })

    test.each([
      ['an empty id', ''],
      ['an id that is not a string', 42]
    ])('fails with a ProtocolError when CompleteUpload answers %s', async (_, completeUpload) => {
      const cloud = answeringWith(webCloudStub({ library: [BOOKS] }), 'CompleteUpload', { data: { completeUpload } })

      await expect(aFolderOf(cloud, BOOKS).folder.upload(aPdf())).rejects.toThrow(WebApi.ProtocolError)
    })

    test.each(['GenerateUploadUrl', 'CompleteUpload'])('renews the web session once when signed out at %s, and completes', async (operationName) => {
      const cloud = signingOutAt(webCloudStub({ library: [BOOKS] }), operationName)

      const document = await aFolderOf(cloud, BOOKS).folder.upload(aPdf())

      expect(cloud.library).toContainEqual(expect.objectContaining({ id: document.id }))
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test('logs ids, sizes, the format and the host only: never the address, the token or a name (SE-5, SH-6)', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      const { folder, store } = aFolderOf(cloud, BOOKS)

      await folder.upload(aPdf('Dune.pdf'))

      const logged = JSON.stringify(store.list())
      expect(logged).not.toContain(STORAGE_ADDRESS_PREFIX)
      expect(logged).not.toMatch(/upload-token|signature|uploads\//)
      expect(logged).not.toMatch(/Dune|Books/)
    })
  })

  describe('#validateIsStillInTheCloud', () => {
    test('passes for a folder among the library\'s folders', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })

      await expect(aFolderOf(cloud, BOOKS).folder.validateIsStillInTheCloud('move document 9f1c into b7d2')).resolves.toBeUndefined()
      expect(operationsSent(cloud.requests)).toEqual(['Folders'])
    })

    test('passes for a folder created through the same file system, before the listing shows it', async () => {
      const cloud = webCloudStub({ listingLag: Infinity })
      const { dependencies } = dependenciesOf(cloud)
      const papers = await dependencies.fileSystem.topLevelFolder.createFolder('Papers')

      await expect(papers.validateIsStillInTheCloud('upload into it')).resolves.toBeUndefined()
    })

    test('passes for the top level, reading nothing', async () => {
      const cloud = webCloudStub()
      const { dependencies } = dependenciesOf(cloud)

      await expect(dependencies.fileSystem.topLevelFolder.validateIsStillInTheCloud('move document 9f1c into root')).resolves.toBeUndefined()
      expect(cloud.requests).toEqual([])
    })

    test.each([
      ['deleted', { id: 'f00d0000-0000-4000-8000-000000000009', name: 'Gone', parentId: null }],
      ['in the trash', OLD],
      ['under a trashed folder', INSIDE_OLD]
    ])('fails with an ArgumentError, logging the action, when the folder is %s', async (_, item) => {
      const { folder, store } = aFolderOf(webCloudStub({ library: [BOOKS, OLD, INSIDE_OLD] }), item)

      await expect(folder.validateIsStillInTheCloud('move document 9f1c into it')).rejects.toThrow(WebApi.ArgumentError)
      expect(levelsLogged(store)).toContain('warn')
    })
  })
})
