import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { GraphqlClient } from '../../../src/lib/remarkable_cloud/web_api/graphql/client.js'
import { HttpClient } from '../../../src/lib/remarkable_cloud/web_api/http/client.js'
import { Session } from '../../../src/lib/remarkable_cloud/web_api/session.js'

const OPERATIONS = JSON.parse(readFileSync(
  new URL('../../fixtures/remarkable_cloud/golden/web_api/operations.json', import.meta.url),
  'utf8'
))

/** The operations the web app sent, by name, as recorded in `operations.json`. */
export const RECORDED_OPERATIONS = OPERATIONS

/** The `User` operation as the web app sent it: `query`, `variables` and `signedOutResponse`. */
export const RECORDED_USER = OPERATIONS.User

/** A made-up signed-in user, with the fields the web app's recorded `User` query asks for; never a real account (SE-5). */
export const FAKE_USER = {
  name: 'reader@example.com',
  email: 'reader@example.com',
  familyName: null,
  givenName: null,
  organization: null,
  connection: null,
  organizationDisplayName: null,
  subscription: null,
  emailVerified: true,
  tectonic: null,
  sub: 'auth0|account-fixture',
  roles: [],
  __typename: 'User'
}

const EVENTS_GOLDEN = new URL('../../fixtures/remarkable_cloud/golden/events/', import.meta.url)

/** The recorded answer that gives the address of the event stream: `{ response: { sseUrl } }`, its id a placeholder. */
export const RECORDED_EVENTS_ADDRESS = JSON.parse(readFileSync(new URL('events_url.json', EVENTS_GOLDEN), 'utf8'))

/** A recorded stream of server-sent events: a keep-alive, then `libUpdate` and `libUpdateV2` for four changes. */
export const RECORDED_EVENTS = readFileSync(new URL('library_events.txt', EVENTS_GOLDEN), 'utf8')

export const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'
export const EVENTS_ADDRESS_URL = 'https://app.remarkable.com/api/events/url'
export const LOGIN_URL = 'https://app.remarkable.com/api/auth/login?returnTo=%2F'
export const RENEWED_URL = 'https://app.remarkable.com/'
export const SIGN_IN_URL = 'https://auth.remarkable.com/u/login/identifier?state=state-fixture'

/** Where the stub's stream addresses start; each ends with a made-up id (`events-id-fixture-1`), never a real one (SE-5). */
export const STREAM_ADDRESS_PREFIX = 'https://web.eu.tectonic.remarkable.com/doc/v2/events/'

/**
 * Where the stub's signed storage addresses start, on the recorded host; each
 * goes on with a made-up path and signature, never a real one (SE-5).
 */
export const STORAGE_ADDRESS_PREFIX = 'https://storage.googleapis.com/rm-client-file-imports-stub/'

/**
 * An answer as `fetch` resolves with it, reduced to what HttpClient reads.
 *
 * @param {{ status?: number, url?: string, body?: string }} [answer]
 */
export function answer ({ status = 200, url = GRAPHQL_URL, body = '' } = {}) {
  return { status, url, text: async () => body }
}

/** An answer whose body is `json`, as JSON. */
export const jsonAnswer = (json, options) => answer({ ...options, body: JSON.stringify(json) })

/** The answer to a GraphQL request with these results, one per operation. */
export const graphqlAnswer = (...results) => jsonAnswer(results)

/** The GraphQL error the API answers a request sent while signed out with. */
export const UNAUTHENTICATED = {
  errors: [{ message: 'Access denied! You need to be authenticated to perform this action!', extensions: { code: 'UNAUTHENTICATED' } }],
  data: null
}

/**
 * @typedef {object} LibraryItem an item of the stub's library
 * @property {string} id
 * @property {'folder' | 'document'} type
 * @property {string} name
 * @property {string | null} parentId null at the top level, `'trash'` in the trash
 */

const TOP_LEVEL_ID = 'root'
const TRASH_ID = 'trash'

/** Per cloud, the items a lagging delete removed that the next read of each still answers. */
const lingeringItems = new WeakMap()

/** Per cloud, the folders `CreateFolder` made that `Folders` leaves out, with how many more reads leave each out. */
const unlistedFolders = new WeakMap()

/** The folders of the cloud `Folders` answers: those not left out; each read counts down what is left out. */
function listedFolders (cloud) {
  const unlisted = unlistedFolders.get(cloud) ?? new Map()
  const folders = cloud.library.filter(({ id, type }) => type === 'folder' && !unlisted.has(id))
  unlisted.forEach((reads, id) => {
    if (reads > 1) unlisted.set(id, reads - 1)
    else unlisted.delete(id)
  })
  return folders
}

/** The answer to an update of ids the library does not hold, as recorded in the notes of 4 Dec 2026. */
const filesNotFound = (ids) => ({
  errors: [{ message: `Files not found: ${ids.join(', ')}`, extensions: { code: 'NOT_FOUND' } }],
  data: null
})

/** The items of the library with these ids, or null when one is missing. */
function itemsWithIds (library, ids) {
  const items = ids.map((id) => library.find((item) => item.id === id))
  return items.includes(undefined) ? null : items
}

/** The items inside the item with this id, all the way down. */
const contentsOf = (library, id) => library
  .filter(({ parentId }) => parentId === id)
  .flatMap((child) => [child, ...contentsOf(library, child.id)])

/** The `__typename` of a library item. */
const typenameOf = ({ type }) => type === 'folder' ? 'Folder' : 'Document'

const FORBIDDEN = 403

/** The library's generation the stub starts from: the recorded one. */
export const RECORDED_GENERATION = OPERATIONS.LibraryGeneration.response.data.files.generation

// The answers to each operation, in the recorded shapes, from the cloud's
// state. Like the web API, they check nothing: a folder is created, or an
// item moved, under any parent, even a missing one.
const operationAnswers = {
  User: () => ({ data: { user: FAKE_USER } }),

  // A folder `CreateFolder` just made is left out of the next `listingLag` reads.
  Folders: (cloud, { limit, offset }) => {
    const folders = listedFolders(cloud)
    const nodes = folders.slice(offset, offset + limit).map(({ id, name, parentId }) => (
      { __typename: 'Folder', id, name, parentId, hash: `hash-${id}`, count: 0, updatedAt: '2026-12-04T08:36:14.953Z' }
    ))
    const pageInfo = { hasNext: offset + limit < folders.length, count: folders.length, offset, __typename: 'PageInfo' }
    return { data: { folders: { nodes, pageInfo, __typename: 'PaginatedFolders' } } }
  },

  // An unknown id and a folder's id both answer null, with no error. An item a
  // lagging delete removed is still answered, once.
  Document: (cloud, { id }) => {
    const lingering = lingeringItems.get(cloud)
    const document = lingering?.get(id) ?? cloud.library.find((item) => item.id === id && item.type === 'document')
    lingering?.delete(id)
    if (!document) return { data: { document: null } }

    const { name, parentId } = document
    return { data: { document: { __typename: 'Document', id, name, type: 'PDF', hash: `hash-${id}`, parentId } } }
  },

  CreateFolder: (cloud, { input: { name, parentId } }) => {
    const id = randomUUID()
    cloud.library.push({ id, type: 'folder', name, parentId: parentId === TOP_LEVEL_ID ? null : parentId })
    if (cloud.listingLag > 0) {
      if (!unlistedFolders.has(cloud)) unlistedFolders.set(cloud, new Map())
      unlistedFolders.get(cloud).set(id, cloud.listingLag)
    }
    return {
      data: {
        createFolder: { id, name, parentId, updatedAt: '2026-12-04T08:36:14.953Z', __typename: 'Folder', pinned: false }
      }
    }
  },

  // A file of any kind, as the same operation renames folders too.
  RenameFile: ({ library }, { ids, input: { name } }) => {
    const items = itemsWithIds(library, ids)
    if (!items) return filesNotFound(ids)

    items.forEach((item) => { item.name = name })
    return { data: { updateFiles: items.map((item) => ({ __typename: typenameOf(item), id: item.id, name, hash: `hash-${item.id}` })) } }
  },

  // Into any parent, "trash" included, echoing the new parent as sent.
  MoveFiles: ({ library }, { ids, input: { parent } }) => {
    const items = itemsWithIds(library, ids)
    if (!items) return filesNotFound(ids)

    items.forEach((item) => { item.parentId = parent === TOP_LEVEL_ID ? null : parent })
    return { data: { updateFiles: items.map((item) => ({ __typename: typenameOf(item), id: item.id, parentId: parent })) } }
  },

  // Only items in the trash, each with everything inside it; any other id
  // counts 0, with no error. A lagging delete misses, or leaves what it
  // removed readable once, and the next one does not lag.
  DeleteFilesRecursively: (cloud, { ids }) => {
    const { library, lagging } = cloud
    cloud.lagging = null
    if (lagging === 'delete') return { data: { deleteFilesRecursively: 0 } }

    const deleted = library
      .filter(({ id, parentId }) => ids.includes(id) && parentId === TRASH_ID)
      .flatMap((item) => [item, ...contentsOf(library, item.id)])
    deleted.forEach((item) => library.splice(library.indexOf(item), 1))
    if (lagging === 'read') lingeringItems.set(cloud, new Map(deleted.map((item) => [item.id, item])))

    return { data: { deleteFilesRecursively: deleted.length } }
  },

  LibraryGeneration: ({ generation }) => ({ data: { files: { generation, __typename: 'PaginatedFiles' } } }),

  // Accepts any content type, as the web API does.
  GenerateUploadUrl: ({ uploads }, { input: { contentType, contentLength } }) => {
    const gcsPath = `uploads/${randomUUID()}`
    const uploadUrl = `${STORAGE_ADDRESS_PREFIX}${encodeURIComponent(gcsPath)}?X-Goog-Expires=300&X-Goog-Signature=signature-fixture`
    const uploadToken = `upload-token-fixture-${uploads.size + 1}`
    uploads.set(gcsPath, { uploadUrl, uploadToken, contentType, contentLength, stored: false, completed: false })
    return { data: { generateUploadUrl: { uploadUrl, gcsPath, uploadToken } } }
  },

  // Adds the document under any parent, even a missing one, as the web API
  // does; but only once its file is in storage, and only once per token.
  CompleteUpload: ({ library, uploads }, { input: { gcsPath, uploadToken, fileName, parentId } }) => {
    const upload = uploads.get(gcsPath)
    if (!upload?.stored || upload.completed || upload.uploadToken !== uploadToken) {
      return { errors: [{ message: `No such object: ${gcsPath}`, extensions: { code: 'SERVER_ERROR' } }], data: null }
    }

    upload.completed = true
    const id = randomUUID()
    library.push({ id, type: 'document', name: fileName.replace(/\.[^.]+$/, ''), parentId: parentId === TOP_LEVEL_ID ? null : parentId })
    return { data: { completeUpload: id } }
  }
}

/** The answer to an operation the stub does not know, as the API answers a query it cannot run. */
const unknownOperation = (name) => ({
  errors: [{ message: `webCloudStub does not answer ${name}`, extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }]
})

/**
 * The result the stub answers one GraphQL operation with: while the session
 * is not valid, its recorded signed-out answer (`User`: `{ user: null }`;
 * `Document`: `{ document: null }` together with the `UNAUTHENTICATED` error),
 * or the `UNAUTHENTICATED` error for an operation recorded only signed in;
 * otherwise an answer from the library.
 *
 * @param {{ library: LibraryItem[], generation: number, uploads: Map<string, object> }} cloud the cloud's state
 * @param {{ operationName: string, variables: object }} operation
 * @param {boolean} sessionValid
 * @returns {object}
 */
function webCloudResult (cloud, { operationName, variables }, sessionValid) {
  if (!sessionValid) return RECORDED_OPERATIONS[operationName]?.signedOutResponse ?? UNAUTHENTICATED

  const answerFor = operationAnswers[operationName]
  return answerFor ? answerFor(cloud, variables) : unknownOperation(operationName)
}

/**
 * @typedef {object} StubEventStream a stream of server-sent events the stub
 *   serves, which the test writes to
 * @property {(text: string) => void} write sends text down the stream, as it would arrive
 * @property {() => void} end ends the stream, as the server may at any time
 * @property {() => void} breakOff breaks the connection off
 * @property {boolean} open whether it is still open: not ended, broken off, cancelled or aborted
 */

/**
 * A stream the test writes to, served as `fetch` answers it.
 *
 * @param {string} url its address
 * @param {AbortSignal} [signal] aborts it, as it aborts a real stream
 * @returns {{ stream: StubEventStream, response: { status: number, url: string, body: ReadableStream<Uint8Array> } }}
 */
function anEventStream (url, signal) {
  const encoder = new TextEncoder()
  let controller
  const stream = {
    open: true,
    write: (text) => controller.enqueue(encoder.encode(text)),
    end: () => {
      stream.open = false
      controller.close()
    },
    breakOff: () => {
      stream.open = false
      controller.error(new TypeError('network error'))
    }
  }
  const body = new ReadableStream({
    start: (streamController) => { controller = streamController },
    cancel: () => { stream.open = false }
  })
  signal?.addEventListener('abort', () => {
    if (stream.open) controller.error(signal.reason)
    stream.open = false
  }, { once: true })

  return { stream, response: { status: 200, url, body } }
}

/**
 * A stand-in for app.remarkable.com, its login, its event stream and the
 * storage files are uploaded to, answering `fetch` as the recorded web API
 * does: the `User`, `Folders`, `Document`, `CreateFolder`, `RenameFile`,
 * `MoveFiles`, `DeleteFilesRecursively`, `LibraryGeneration`,
 * `GenerateUploadUrl` and `CompleteUpload` operations,
 * from a small library seeded per test; the login's redirects; the events
 * address, which hands out a new stream address each time, each opening
 * once (a used or unknown one answers 403, as recorded); and the PUT of a
 * file to the signed address `GenerateUploadUrl` handed out, answered 200,
 * or 403 when the address was not handed out, is used, or the content type
 * or size is not the one signed.
 *
 * - `signedIn`: whether the web session is valid at first;
 * - `login`: what the login does: `'renews'` (reMarkable's login remembers the
 *   user, so the session is renewed), `'signed-out'` (it ends at the sign-in
 *   page) or `'renews-without-signing-in'` (it ends at the web app, and the
 *   API still answers signed out);
 * - `library`: the items the account holds; the stub changes it as operations
 *   create items, so a test reads it back as `cloud.library`;
 * - `generation`: the library's generation (the recorded one unless given);
 *   a test changes it as `cloud.generation`;
 * - `lagging`: how the next `DeleteFilesRecursively` lags, as deleting does
 *   right after a move to the trash: `'delete'` (it misses, answering 0) or
 *   `'read'` (it deletes, but the next `Document` read of each item still
 *   answers it). Only that one lags; a test sets it again as `cloud.lagging`.
 * - `listingLag`: how many `Folders` reads leave out a folder `CreateFolder`
 *   makes, as the cloud's listing trails its writes (0 unless given;
 *   `Infinity` for a cloud whose listing has stalled); a test changes it as
 *   `cloud.listingLag`, for the folders created after.
 *
 * The login answers after a timer, like the real redirects take a moment, so
 * requests sent together all find YoLeo signed out before it is renewed. A
 * request whose signal is already aborted is refused and not kept, as
 * `fetch` refuses it without sending it. `CompleteUpload` adds the document
 * only once its file is stored, once per token.
 *
 * @example
 * const cloud = webCloudStub({
 *   library: [
 *     { id: 'b7d2…', type: 'folder', name: 'Books', parentId: null },
 *     { id: '9f1c…', type: 'document', name: 'Dune', parentId: 'b7d2…' }
 *   ]
 * })
 * cloud.requests   // what was sent
 * cloud.library    // the library after the test
 * const stream = await cloud.openedStream(0)   // the first stream opened
 * stream.write(RECORDED_EVENTS)
 *
 * @param {{ signedIn?: boolean, login?: 'renews' | 'signed-out' | 'renews-without-signing-in', library?: LibraryItem[], generation?: number, lagging?: 'delete' | 'read' | null, listingLag?: number }} [cloud]
 * @returns {{ fetch: typeof fetch, requests: Array<{ url: string } & RequestInit>, library: LibraryItem[], generation: number, lagging: 'delete' | 'read' | null, listingLag: number, uploads: Map<string, object>, streams: StubEventStream[], openedStream: (index: number) => Promise<StubEventStream> }}
 */
export function webCloudStub ({ signedIn = true, login = 'renews', library = [], generation = RECORDED_GENERATION, lagging = null, listingLag = 0 } = {}) {
  const requests = []
  const issuedAddresses = new Set()
  const usedAddresses = new Set()
  const streamWaiters = []
  const uploads = new Map()
  let sessionValid = signedIn

  const answerTheLogin = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (login === 'signed-out') return answer({ url: SIGN_IN_URL, body: '<html></html>' })

    if (login === 'renews') sessionValid = true
    return answer({ url: RENEWED_URL, body: '<html></html>' })
  }

  const answerTheEventsAddress = () => {
    if (!sessionValid) return answer({ status: 401, url: EVENTS_ADDRESS_URL, body: 'Unauthorized' })

    const sseUrl = `${STREAM_ADDRESS_PREFIX}events-id-fixture-${issuedAddresses.size + 1}`
    issuedAddresses.add(sseUrl)
    return jsonAnswer({ sseUrl }, { url: EVENTS_ADDRESS_URL })
  }

  const openTheStream = (url, signal) => {
    if (!issuedAddresses.has(url) || usedAddresses.has(url)) return jsonAnswer({ message: 'Forbidden' }, { status: 403, url })

    usedAddresses.add(url)
    const { stream, response } = anEventStream(url, signal)
    cloud.streams.push(stream)
    streamWaiters
      .filter(({ index }) => index < cloud.streams.length)
      .forEach((waiter) => {
        streamWaiters.splice(streamWaiters.indexOf(waiter), 1)
        waiter.resolve(cloud.streams[waiter.index])
      })
    return response
  }

  // As Google Cloud Storage does: 403 unless the address was handed out, is
  // not used yet, and the content type and size are the ones it was signed for.
  const answerAsStorageDoes = (url, { headers, body }) => {
    const upload = [...uploads.values()].find(({ uploadUrl }) => uploadUrl === url)
    const signed = upload && !upload.stored && headers['content-type'] === upload.contentType && body.size === upload.contentLength
    if (!signed) return answer({ status: FORBIDDEN, url, body: '<Error><Code>SignatureDoesNotMatch</Code></Error>' })

    upload.stored = true
    return answer({ url })
  }

  const fetch = async (url, init = {}) => {
    if (init.signal?.aborted) throw init.signal.reason
    requests.push({ url, ...init })

    if (url === LOGIN_URL) return answerTheLogin()
    if (url === EVENTS_ADDRESS_URL) return answerTheEventsAddress()
    if (url.startsWith(STREAM_ADDRESS_PREFIX)) return openTheStream(url, init.signal)
    if (url.startsWith(STORAGE_ADDRESS_PREFIX)) return answerAsStorageDoes(url, init)
    if (url === GRAPHQL_URL) {
      return graphqlAnswer(...JSON.parse(init.body).map((operation) => webCloudResult(cloud, operation, sessionValid)))
    }
    return answer({ status: 404, url })
  }

  // The stream opened `index`-th (from 0), once it is.
  const openedStream = (index) => new Promise((resolve) => {
    if (index < cloud.streams.length) resolve(cloud.streams[index])
    else streamWaiters.push({ index, resolve })
  })

  const cloud = {
    fetch,
    requests,
    library: library.map((item) => ({ ...item })),
    generation,
    lagging,
    listingLag,
    uploads,
    streams: [],
    openedStream
  }
  return cloud
}

/**
 * The cloud, answering the operation `operationName` with `result` instead:
 * for answers the web API should never give.
 *
 * @param {ReturnType<typeof webCloudStub>} cloud
 * @param {string} operationName
 * @param {object} result
 */
export function answeringWith (cloud, operationName, result) {
  const fetch = async (url, init) => {
    if (url !== GRAPHQL_URL || JSON.parse(init.body)[0].operationName !== operationName) return cloud.fetch(url, init)

    cloud.requests.push({ url, ...init })
    return graphqlAnswer(result)
  }
  return { ...cloud, fetch }
}

/**
 * The cloud, answering every PUT to storage with `answerTheStorage` instead:
 * an error, a late answer, or no answer at all.
 *
 * @param {ReturnType<typeof webCloudStub>} cloud
 * @param {(url: string, init: RequestInit) => Promise<object>} answerTheStorage
 */
export function answeringStorageWith (cloud, answerTheStorage) {
  const fetch = async (url, init) => {
    if (!url.startsWith(STORAGE_ADDRESS_PREFIX)) return cloud.fetch(url, init)

    cloud.requests.push({ url, ...init })
    return answerTheStorage(url, init)
  }
  return { ...cloud, fetch }
}

/** The names of the GraphQL operations sent, in order. */
export const operationsSent = (requests) => requests
  .filter(({ url }) => url === GRAPHQL_URL)
  .flatMap(({ body }) => JSON.parse(body).map(({ operationName }) => operationName))

/** A logger keeping its logs in memory, and its store to read them back. */
export function memoryLogger () {
  const store = new MemoryLogStore()
  return { logger: new Logger({ store }), store }
}

/**
 * The web API's clients wired as `WebApi.connect` wires them, sending with
 * `fetch`, and the store of their logs.
 *
 * @param {{ fetch: typeof fetch, timeoutMs?: number }} options
 */
export function webApiClients ({ fetch, timeoutMs }) {
  const { logger, store } = memoryLogger()
  const httpClient = new HttpClient({ logger, fetch, timeoutMs })
  const session = new Session({ httpClient, logger })
  return { httpClient, session, graphqlClient: new GraphqlClient({ httpClient, session, logger }), logger, store }
}

/**
 * The cloud, answering with `Response`s as the browser's `fetch` does
 * (with `headers`, `clone()` and the address the request ended at), for code
 * that reads answers itself: the recorder's `RecordingFetch` and `WriteGuard`.
 * A stream is answered as `text/event-stream`, anything else as JSON.
 *
 * @param {ReturnType<typeof webCloudStub>} cloud
 */
export function answeringWithResponses (cloud) {
  const fetch = async (url, init) => {
    const answered = await cloud.fetch(url, init)
    const stream = answered.body !== undefined
    const body = stream ? answered.body : (await answered.text()) || null
    const response = new Response(body, { status: answered.status, headers: { 'content-type': stream ? 'text/event-stream' : 'application/json' } })
    Object.defineProperty(response, 'url', { value: answered.url })
    return response
  }
  return { ...cloud, fetch }
}
