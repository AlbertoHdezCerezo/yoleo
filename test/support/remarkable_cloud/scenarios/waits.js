// How the scenarios wait for the cloud. On the real cloud a write shows a
// second or so later; in the specs the same waits run on Jest's fake timers.

import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlClient } from '../../../../src/lib/remarkable_cloud/web_api/graphql/client.js'
import { HttpClient } from '../../../../src/lib/remarkable_cloud/web_api/http/client.js'
import { Session } from '../../../../src/lib/remarkable_cloud/web_api/session.js'

/** @typedef {import('../../../../src/lib/remarkable_cloud/web_api/file_system.js').FileSystem} FileSystem */
/** @typedef {import('../../../../src/lib/logging/logger.js').Logger} Logger */
/** @typedef {import('../../../../src/lib/remarkable_cloud/web_api/document.js').Document} Document */
/** @typedef {import('../../../../src/lib/remarkable_cloud/web_api/folder.js').Folder} Folder */

/**
 * The waits before each read back: a write usually shows a second later, but
 * the folder listing has lagged by a minute or more (7 Dec 2026).
 */
const READ_BACK_WAITS_MS = [1000, 2000, 4000, 8000, 15_000, 30_000, 60_000]

/** @param {number} ms */
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Reads a document back, after growing waits (1 s, 2 s, 4 s… up to two
 * minutes in all), until `isDone` holds or the waits run out.
 *
 * @param {FileSystem} fileSystem
 * @param {string} id the document's id
 * @param {(document: Document | null) => boolean} isDone
 * @param {number[]} [waitsMs]
 * @returns {Promise<Document | null>} the last answer
 */
export async function readBackUntil (fileSystem, id, isDone, [waitMs, ...waits] = READ_BACK_WAITS_MS) {
  await wait(waitMs)
  const document = await fileSystem.findDocumentById(id)
  if (isDone(document) || waits.length === 0) return document
  return readBackUntil(fileSystem, id, isDone, waits)
}

/**
 * A file system of its own on `fetch`, for what the cloud itself lists: the
 * account's file system lists the folders it created before the cloud does.
 * It sends nothing until asked.
 *
 * @param {object} options
 * @param {typeof fetch} options.fetch what the account sends with
 * @param {Logger} options.logger
 * @returns {FileSystem}
 */
export function aFileSystemOfItsOwn ({ fetch, logger }) {
  const httpClient = new HttpClient({ logger, fetch })
  const graphqlClient = new GraphqlClient({ httpClient, session: new Session({ httpClient, logger }), logger })
  return new WebApi.FileSystem({ graphqlClient, logger })
}

/**
 * Lists the folders, after the same growing waits, until the one with this
 * id is among them or the waits run out: a new folder is listed later.
 *
 * @param {FileSystem} fileSystem
 * @param {string} id the folder's id
 * @param {number[]} [waitsMs]
 * @returns {Promise<Folder | null>} the folder as listed, or null
 */
export async function listedFolder (fileSystem, id, [waitMs, ...waits] = READ_BACK_WAITS_MS) {
  await wait(waitMs)
  const folder = (await fileSystem.listFolders()).find((listed) => listed.id === id) ?? null
  if (folder || waits.length === 0) return folder
  return listedFolder(fileSystem, id, waits)
}

/**
 * Downloads a file into the folder, and waits until the cloud reads it back.
 *
 * @param {import('../../../../src/lib/remarkable_cloud/web_api/folder.js').Folder} folder
 * @param {FileSystem} fileSystem
 * @param {File} file
 * @param {string} name
 * @returns {Promise<{ document: Document, found: Document | null }>} what `upload` answered, and what the cloud reads back
 */
export async function uploadAndReadBack (folder, fileSystem, file, name) {
  const document = await folder.upload(file, { name })
  const found = await readBackUntil(fileSystem, document.id, (read) => read !== null)
  return { document, found }
}

/**
 * The promise, or a failure once `ms` have passed.
 *
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {string} what what is awaited, for the failure
 * @returns {Promise<T>}
 */
export async function within (promise, ms, what) {
  let timer
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${what}: nothing after ${ms} ms`)), ms)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}
