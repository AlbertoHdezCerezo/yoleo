import {
  EVENTS_ADDRESS_URL,
  GRAPHQL_URL,
  RECORDED_EVENTS,
  RECORDED_EVENTS_ADDRESS,
  RECORDED_GENERATION,
  RECORDED_OPERATIONS,
  STORAGE_ADDRESS_PREFIX,
  STREAM_ADDRESS_PREFIX,
  answeringWithResponses,
  webCloudStub
} from './web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const DUNE = { id: '9f1c0d2e-0000-4000-8000-000000000003', type: 'document', name: 'Dune', parentId: BOOKS.id }
const OLD = { id: '77ab0000-0000-4000-8000-000000000004', type: 'folder', name: 'Old', parentId: 'trash' }
const INSIDE_OLD = { id: '88cd0000-0000-4000-8000-000000000005', type: 'folder', name: 'Inside old', parentId: OLD.id }
const IN_INSIDE_OLD = { id: 'adad0000-0000-4000-8000-000000000006', type: 'document', name: 'Kept', parentId: INSIDE_OLD.id }
const TRASHED = { id: 'beef0000-0000-4000-8000-000000000007', type: 'document', name: 'Trashed', parentId: 'trash' }

// The keys of a value, all the way down: what makes two answers the same shape.
const shapeOf = (value) => {
  if (Array.isArray(value)) return value.length === 0 ? [] : [shapeOf(value[0])]
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shapeOf(value[key])]))
  }
  return 'value'
}

// What the stub answers one operation with.
async function resultOf (cloud, operationName, variables) {
  const response = await cloud.fetch(GRAPHQL_URL, {
    method: 'POST',
    body: JSON.stringify([{ operationName, variables, query: RECORDED_OPERATIONS[operationName].query }])
  })
  const [result] = JSON.parse(await response.text())
  return result
}

describe('webCloudStub', () => {
  describe('answers in the recorded shapes', () => {
    test.each([
      ['Folders', 'Folders', { limit: 100, offset: 0 }, RECORDED_OPERATIONS.Folders.response],
      ['Document, for a document', 'Document', { id: DUNE.id }, RECORDED_OPERATIONS.Document.response],
      ['Document, for an unknown id', 'Document', { id: 'unknown' }, RECORDED_OPERATIONS.Document.answers.notFound],
      ['CreateFolder', 'CreateFolder', { input: { name: 'Novels', parentId: BOOKS.id } }, RECORDED_OPERATIONS.CreateFolder.response],
      ['RenameFile', 'RenameFile', { ids: [DUNE.id], input: { name: 'Dune (2021)' } }, RECORDED_OPERATIONS.RenameFile.response],
      ['MoveFiles', 'MoveFiles', { ids: [DUNE.id], input: { parent: 'root' } }, RECORDED_OPERATIONS.MoveFiles.response],
      ['DeleteFilesRecursively', 'DeleteFilesRecursively', { ids: [DUNE.id] }, RECORDED_OPERATIONS.DeleteFilesRecursively.response],
      ['LibraryGeneration', 'LibraryGeneration', { limit: 1 }, RECORDED_OPERATIONS.LibraryGeneration.response],
      ['GenerateUploadUrl', 'GenerateUploadUrl', RECORDED_OPERATIONS.GenerateUploadUrl.variables, RECORDED_OPERATIONS.GenerateUploadUrl.response]
    ])('%s', async (_, operationName, variables, recorded) => {
      const cloud = webCloudStub({ library: [BOOKS, DUNE] })

      expect(shapeOf(await resultOf(cloud, operationName, variables))).toEqual(shapeOf(recorded))
    })
  })

  describe('Folders', () => {
    test('answers only folders, a page at a time', async () => {
      const folders = [1, 2, 3].map((n) => ({ id: `folder-${n}`, type: 'folder', name: `Folder ${n}`, parentId: null }))
      const cloud = webCloudStub({ library: [...folders, DUNE] })

      const { data } = await resultOf(cloud, 'Folders', { limit: 2, offset: 2 })

      expect(data.folders.nodes.map(({ id }) => id)).toEqual(['folder-3'])
      expect(data.folders.pageInfo).toMatchObject({ hasNext: false, count: 3, offset: 2 })
    })

    test('with a lagging listing, leaves a folder just created out of the next reads, then lists it', async () => {
      const cloud = webCloudStub({ library: [BOOKS], listingLag: 2 })
      const { data: { createFolder } } = await resultOf(cloud, 'CreateFolder', { input: { name: 'Novels', parentId: BOOKS.id } })
      const listedIds = async () => (await resultOf(cloud, 'Folders', { limit: 100, offset: 0 })).data.folders.nodes.map(({ id }) => id)

      expect(await listedIds()).toEqual([BOOKS.id])
      expect(await listedIds()).toEqual([BOOKS.id])
      expect(await listedIds()).toEqual([BOOKS.id, createFolder.id])
      expect(cloud.library).toContainEqual(expect.objectContaining({ id: createFolder.id }))
    })

    test('with a stalled listing, never lists a folder created since', async () => {
      const cloud = webCloudStub({ library: [BOOKS] })
      cloud.listingLag = Infinity
      await resultOf(cloud, 'CreateFolder', { input: { name: 'Novels', parentId: BOOKS.id } })

      const reads = await Promise.all([1, 2, 3].map(() => resultOf(cloud, 'Folders', { limit: 100, offset: 0 })))

      reads.forEach(({ data }) => expect(data.folders.nodes.map(({ id }) => id)).toEqual([BOOKS.id]))
    })
  })

  describe('Document', () => {
    test('answers null for a folder\'s id, as the web API does', async () => {
      const result = await resultOf(webCloudStub({ library: [BOOKS] }), 'Document', { id: BOOKS.id })

      expect(result).toEqual(RECORDED_OPERATIONS.Document.answers.notFound)
    })
  })

  describe('CreateFolder', () => {
    test('adds the folder to the library, at the top level for "root", echoing "root"', async () => {
      const cloud = webCloudStub()

      const { data } = await resultOf(cloud, 'CreateFolder', { input: { name: 'Books', parentId: 'root' } })

      expect(data.createFolder.parentId).toBe('root')
      expect(cloud.library).toEqual([{ id: data.createFolder.id, type: 'folder', name: 'Books', parentId: null }])
    })

    test('accepts a parent that does not exist, as the web API does', async () => {
      const cloud = webCloudStub()

      await resultOf(cloud, 'CreateFolder', { input: { name: 'Lost', parentId: 'missing-parent' } })

      expect(cloud.library).toEqual([expect.objectContaining({ name: 'Lost', parentId: 'missing-parent' })])
    })
  })

  describe('RenameFile', () => {
    test('renames the item in the library', async () => {
      const cloud = webCloudStub({ library: [BOOKS, DUNE] })

      const { data } = await resultOf(cloud, 'RenameFile', { ids: [DUNE.id], input: { name: 'Dune (2021)' } })

      expect(data.updateFiles).toEqual([expect.objectContaining({ __typename: 'Document', id: DUNE.id, name: 'Dune (2021)' })])
      expect(cloud.library).toContainEqual({ ...DUNE, name: 'Dune (2021)' })
    })

    test('answers NOT_FOUND for an id the library does not hold, changing nothing', async () => {
      const cloud = webCloudStub({ library: [DUNE] })

      const { errors } = await resultOf(cloud, 'RenameFile', { ids: ['unknown'], input: { name: 'Other' } })

      expect(errors[0].extensions.code).toBe('NOT_FOUND')
      expect(cloud.library).toEqual([DUNE])
    })
  })

  describe('MoveFiles', () => {
    test('moves the item, to the top level for "root", echoing the parent as sent', async () => {
      const cloud = webCloudStub({ library: [BOOKS, DUNE] })

      const { data } = await resultOf(cloud, 'MoveFiles', { ids: [DUNE.id], input: { parent: 'root' } })

      expect(data.updateFiles).toEqual([{ __typename: 'Document', id: DUNE.id, parentId: 'root' }])
      expect(cloud.library).toContainEqual({ ...DUNE, parentId: null })
    })

    test('accepts a parent that does not exist, as the web API does', async () => {
      const cloud = webCloudStub({ library: [DUNE] })

      await resultOf(cloud, 'MoveFiles', { ids: [DUNE.id], input: { parent: 'missing-parent' } })

      expect(cloud.library).toEqual([{ ...DUNE, parentId: 'missing-parent' }])
    })

    test('answers NOT_FOUND for an id the library does not hold', async () => {
      const { errors } = await resultOf(webCloudStub(), 'MoveFiles', { ids: ['unknown'], input: { parent: 'trash' } })

      expect(errors[0].extensions.code).toBe('NOT_FOUND')
    })
  })

  describe('DeleteFilesRecursively', () => {
    test('deletes an item in the trash, counting it', async () => {
      const cloud = webCloudStub({ library: [BOOKS, TRASHED] })

      const { data } = await resultOf(cloud, 'DeleteFilesRecursively', { ids: [TRASHED.id] })

      expect(data.deleteFilesRecursively).toBe(1)
      expect(cloud.library).toEqual([BOOKS])
    })

    test('deletes a trashed folder with everything inside it, as the web API does', async () => {
      const cloud = webCloudStub({ library: [BOOKS, OLD, INSIDE_OLD, IN_INSIDE_OLD] })

      const { data } = await resultOf(cloud, 'DeleteFilesRecursively', { ids: [OLD.id] })

      expect(data.deleteFilesRecursively).toBe(3)
      expect(cloud.library).toEqual([BOOKS])
    })

    test.each([
      ['not in the trash', DUNE.id],
      ['unknown', 'unknown']
    ])('deletes nothing, answering 0, for an item %s', async (_, id) => {
      const cloud = webCloudStub({ library: [BOOKS, DUNE] })

      const { data } = await resultOf(cloud, 'DeleteFilesRecursively', { ids: [id] })

      expect(data.deleteFilesRecursively).toBe(0)
      expect(cloud.library).toEqual([BOOKS, DUNE])
    })

    test('lagging on delete, misses the item once, answering 0', async () => {
      const cloud = webCloudStub({ library: [TRASHED], lagging: 'delete' })

      expect((await resultOf(cloud, 'DeleteFilesRecursively', { ids: [TRASHED.id] })).data.deleteFilesRecursively).toBe(0)
      expect(cloud.library).toEqual([TRASHED])
      expect((await resultOf(cloud, 'DeleteFilesRecursively', { ids: [TRASHED.id] })).data.deleteFilesRecursively).toBe(1)
      expect(cloud.library).toEqual([])
    })

    test('lagging on read, deletes the item, which the next read still answers, once', async () => {
      const cloud = webCloudStub({ library: [TRASHED], lagging: 'read' })

      await resultOf(cloud, 'DeleteFilesRecursively', { ids: [TRASHED.id] })

      expect(cloud.library).toEqual([])
      expect((await resultOf(cloud, 'Document', { id: TRASHED.id })).data.document).toMatchObject({ id: TRASHED.id })
      expect((await resultOf(cloud, 'Document', { id: TRASHED.id })).data.document).toBeNull()
    })
  })

  describe('LibraryGeneration', () => {
    test('answers the recorded generation unless given another', async () => {
      const { data } = await resultOf(webCloudStub(), 'LibraryGeneration', { limit: 1 })

      expect(data.files.generation).toBe(RECORDED_GENERATION)
    })

    test('answers the generation the test set', async () => {
      const cloud = webCloudStub({ generation: 1 })
      cloud.generation = 2

      const { data } = await resultOf(cloud, 'LibraryGeneration', { limit: 1 })

      expect(data.files.generation).toBe(2)
    })
  })

  describe('uploading', () => {
    const PDF = new Blob(['%PDF-1.7 fixture'], { type: 'application/pdf' })

    // Where the stub says to PUT a file of this type and size.
    const anUploadUrl = async (cloud, contentType = 'application/pdf', contentLength = PDF.size) =>
      (await resultOf(cloud, 'GenerateUploadUrl', { input: { contentType, contentLength } })).data.generateUploadUrl

    // PUTs `blob` to `url` as HttpClient sends it; resolves with the status storage answered.
    const put = async (cloud, url, blob = PDF, contentType = 'application/pdf') =>
      (await cloud.fetch(url, { method: 'PUT', credentials: 'omit', headers: { 'content-type': contentType }, body: blob })).status

    const complete = (cloud, { gcsPath, uploadToken }, parentId = BOOKS.id) =>
      resultOf(cloud, 'CompleteUpload', { input: { gcsPath, uploadToken, fileName: 'Dune.pdf', contentType: 'application/pdf', parentId } })

    test('hands out a signed address on the storage host, a new one each time, accepting any content type', async () => {
      const cloud = webCloudStub()

      const first = await anUploadUrl(cloud, 'text/plain')
      const second = await anUploadUrl(cloud)

      expect(first.uploadUrl.startsWith(STORAGE_ADDRESS_PREFIX)).toBe(true)
      expect(new URL(first.uploadUrl).host).toBe(new URL(RECORDED_OPERATIONS.GenerateUploadUrl.response.data.generateUploadUrl.uploadUrl).host)
      expect(second.uploadUrl).not.toBe(first.uploadUrl)
    })

    test('stores a file PUT as signed, and keeps the PUT among the requests', async () => {
      const cloud = webCloudStub()
      const { uploadUrl } = await anUploadUrl(cloud)

      expect(await put(cloud, uploadUrl)).toBe(200)
      expect(cloud.requests.at(-1)).toMatchObject({ url: uploadUrl, method: 'PUT', body: PDF })
      expect([...cloud.uploads.values()][0].stored).toBe(true)
    })

    test.each([
      ['an address it did not hand out', async () => `${STORAGE_ADDRESS_PREFIX}uploads%2Funknown`, PDF, 'application/pdf'],
      ['another content type', async (cloud) => (await anUploadUrl(cloud)).uploadUrl, PDF, 'application/epub+zip'],
      ['another size', async (cloud) => (await anUploadUrl(cloud)).uploadUrl, new Blob(['%PDF-']), 'application/pdf'],
      ['an address used before', async (cloud) => {
        const { uploadUrl } = await anUploadUrl(cloud)
        await put(cloud, uploadUrl)
        return uploadUrl
      }, PDF, 'application/pdf']
    ])('answers 403 to a PUT to %s', async (_, addressFor, blob, contentType) => {
      const cloud = webCloudStub()

      expect(await put(cloud, await addressFor(cloud), blob, contentType)).toBe(403)
    })

    test('adds the document once its file is stored, under a missing parent too, as the web API does', async () => {
      const cloud = webCloudStub()
      const upload = await anUploadUrl(cloud)
      await put(cloud, upload.uploadUrl)

      const result = await complete(cloud, upload, 'missing-parent')

      expect(shapeOf(result)).toEqual(shapeOf(RECORDED_OPERATIONS.CompleteUpload.response))
      expect(cloud.library).toEqual([{ id: result.data.completeUpload, type: 'document', name: 'Dune', parentId: 'missing-parent' }])
    })

    test('puts the document at the top level for "root"', async () => {
      const cloud = webCloudStub()
      const upload = await anUploadUrl(cloud)
      await put(cloud, upload.uploadUrl)

      await complete(cloud, upload, 'root')

      expect(cloud.library[0].parentId).toBeNull()
    })

    test('refuses CompleteUpload before the file is stored, adding nothing', async () => {
      const cloud = webCloudStub()

      const result = await complete(cloud, await anUploadUrl(cloud))

      expect(result.errors[0].extensions.code).toBe('SERVER_ERROR')
      expect(cloud.library).toEqual([])
    })

    test('refuses CompleteUpload a second time with the same token, adding nothing', async () => {
      const cloud = webCloudStub()
      const upload = await anUploadUrl(cloud)
      await put(cloud, upload.uploadUrl)
      await complete(cloud, upload)

      const result = await complete(cloud, upload)

      expect(result.errors[0].extensions.code).toBe('SERVER_ERROR')
      expect(cloud.library).toHaveLength(1)
    })
  })

  describe('signed out', () => {
    test.each([
      ['User', {}],
      ['Folders', { limit: 100, offset: 0 }],
      ['Document', { id: DUNE.id }],
      ['LibraryGeneration', { limit: 1 }]
    ])('answers %s exactly as recorded', async (operationName, variables) => {
      const result = await resultOf(webCloudStub({ signedIn: false, library: [DUNE] }), operationName, variables)

      expect(result).toEqual(RECORDED_OPERATIONS[operationName].signedOutResponse)
    })

    test('answers an operation recorded only signed in with the UNAUTHENTICATED error', async () => {
      const result = await resultOf(webCloudStub({ signedIn: false }), 'CreateFolder', { input: { name: 'Books', parentId: 'root' } })

      expect(result.errors[0].extensions.code).toBe('UNAUTHENTICATED')
    })
  })

  describe('the events address', () => {
    test('answers in the recorded shape, a new stream address each time', async () => {
      const cloud = webCloudStub()

      const first = JSON.parse(await (await cloud.fetch(EVENTS_ADDRESS_URL)).text())
      const second = JSON.parse(await (await cloud.fetch(EVENTS_ADDRESS_URL)).text())

      expect(shapeOf(first)).toEqual(shapeOf(RECORDED_EVENTS_ADDRESS.response))
      expect(new URL(first.sseUrl).host).toBe(new URL(RECORDED_EVENTS_ADDRESS.response.sseUrl).host)
      expect(second.sseUrl).not.toBe(first.sseUrl)
    })

    test('answers 401 signed out, as recorded', async () => {
      const response = await webCloudStub({ signedIn: false }).fetch(EVENTS_ADDRESS_URL)

      expect(response.status).toBe(401)
    })
  })

  describe('the event stream', () => {
    // The address the stub hands out next.
    const anAddress = async (cloud) => JSON.parse(await (await cloud.fetch(EVENTS_ADDRESS_URL)).text()).sseUrl

    // Everything a stream body holds until it ends.
    const textOf = (body) => new Response(body).text()

    test('serves what the test writes, until it ends', async () => {
      const cloud = webCloudStub()
      const response = await cloud.fetch(await anAddress(cloud))
      const stream = await cloud.openedStream(0)

      stream.write(RECORDED_EVENTS)
      stream.end()

      expect(response.status).toBe(200)
      expect(await textOf(response.body)).toBe(RECORDED_EVENTS)
      expect(stream.open).toBe(false)
    })

    test.each([
      ['used before', async (cloud) => {
        const address = await anAddress(cloud)
        await cloud.fetch(address)
        return address
      }],
      ['never handed out', async () => `${STREAM_ADDRESS_PREFIX}unknown`]
    ])('answers 403 to an address %s, as recorded', async (_, addressFor) => {
      const cloud = webCloudStub()

      const response = await cloud.fetch(await addressFor(cloud))

      expect(response.status).toBe(403)
    })

    test('aborts the stream when its signal aborts, and refuses a request already aborted', async () => {
      const cloud = webCloudStub()
      const controller = new AbortController()
      const response = await cloud.fetch(await anAddress(cloud), { signal: controller.signal })
      const sent = cloud.requests.length

      controller.abort()

      await expect(textOf(response.body)).rejects.toThrow()
      await expect(cloud.fetch(await anAddress(cloud), { signal: controller.signal })).rejects.toThrow()
      expect(cloud.requests).toHaveLength(sent + 1)
      expect(cloud.streams[0].open).toBe(false)
    })
  })

  test('does not change the library it was seeded with', async () => {
    const library = [BOOKS]
    await resultOf(webCloudStub({ library }), 'CreateFolder', { input: { name: 'Novels', parentId: BOOKS.id } })

    expect(library).toEqual([BOOKS])
  })
})

describe('answeringWithResponses', () => {
  test('answers a request with a Response, its JSON body and where it ended', async () => {
    const cloud = answeringWithResponses(webCloudStub())
    const response = await cloud.fetch(EVENTS_ADDRESS_URL)

    expect(response).toBeInstanceOf(Response)
    expect(response.url).toBe(EVENTS_ADDRESS_URL)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await response.clone().json()).toEqual({ sseUrl: `${STREAM_ADDRESS_PREFIX}events-id-fixture-1` })
  })

  test('answers a stream as an event stream', async () => {
    const cloud = answeringWithResponses(webCloudStub())
    const { sseUrl } = await (await cloud.fetch(EVENTS_ADDRESS_URL)).json()
    const response = await cloud.fetch(sseUrl)

    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(response.body).toBeInstanceOf(ReadableStream)
  })
})
