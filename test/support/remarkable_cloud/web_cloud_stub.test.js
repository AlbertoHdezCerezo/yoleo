import {
  EVENTS_ADDRESS_URL,
  GRAPHQL_URL,
  RECORDED_EVENTS,
  RECORDED_EVENTS_ADDRESS,
  RECORDED_GENERATION,
  RECORDED_OPERATIONS,
  STREAM_ADDRESS_PREFIX,
  webCloudStub
} from './web_cloud_stub.js'

const BOOKS = { id: 'b7d2c1a0-0000-4000-8000-000000000001', type: 'folder', name: 'Books', parentId: null }
const DUNE = { id: '9f1c0d2e-0000-4000-8000-000000000003', type: 'document', name: 'Dune', parentId: BOOKS.id }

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
      ['LibraryGeneration', 'LibraryGeneration', { limit: 1 }, RECORDED_OPERATIONS.LibraryGeneration.response]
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
