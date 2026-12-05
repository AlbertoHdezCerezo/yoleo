// How the scenarios wait for the cloud. On the real cloud a write shows a
// second or so later; in the specs the same waits run on Jest's fake timers.

/** @typedef {import('../../../../src/lib/remarkable_cloud/web_api/file_system.js').FileSystem} FileSystem */
/** @typedef {import('../../../../src/lib/remarkable_cloud/web_api/document.js').Document} Document */

/** The wait before each read back: a write shows in reads about a second later. */
const READ_BACK_WAIT_MS = 1000
/** How many times a document is read back before the scenario takes the last answer. */
const READ_BACK_TRIES = 10

/** @param {number} ms */
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Reads a document back, a second apart, until `isDone` holds or the tries
 * run out.
 *
 * @param {FileSystem} fileSystem
 * @param {string} id the document's id
 * @param {(document: Document | null) => boolean} isDone
 * @param {number} [tries]
 * @returns {Promise<Document | null>} the last answer
 */
export async function readBackUntil (fileSystem, id, isDone, tries = READ_BACK_TRIES) {
  await wait(READ_BACK_WAIT_MS)
  const document = await fileSystem.findDocumentById(id)
  if (isDone(document) || tries === 1) return document
  return readBackUntil(fileSystem, id, isDone, tries - 1)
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
