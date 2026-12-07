import { BaseApi } from '../base_api/base_api.js'
import { Document } from './document.js'
import { FileTooLargeError, NetworkError, ProtocolError } from './errors.js'
import { LOG_CONTEXT } from '../log_context.js'
import * as Operations from './graphql/operations/index.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */
/** @typedef {import('./graphql/client.js').GraphqlClient} GraphqlClient */
/** @typedef {import('./graphql/nodes/folder_node.js').FolderNode} FolderNode */
/** @typedef {import('./file_system.js').FileSystem} FileSystem */
/** @typedef {import('../base_api/folder.js').UploadOptions} UploadOptions */

/** The web API's id for the top level in writes; reads give top-level items `parentId` null. */
export const TOP_LEVEL_ID = 'root'

/** The web API's parent id for items in the trash. */
export const TRASH_ID = 'trash'

/**
 * The largest file the cloud accepts, in bytes: 200 MiB (measured in #33;
 * `GenerateUploadUrl` refuses one byte more).
 */
export const FILE_SIZE_LIMIT = 209_715_200

/**
 * The formats the tablet opens, by content type: the extension `CompleteUpload`
 * strips from the file name, and the bytes such a file starts with.
 */
const FORMATS = new Map([
  ['application/pdf', { extension: 'pdf', signature: '%PDF-' }],
  ['application/epub+zip', { extension: 'epub', signature: 'PK\x03\x04' }]
])

/** The only host the manifest lets YoLeo send a file to (SE-6): another one is added on purpose. */
const STORAGE_HOST = 'storage.googleapis.com'

// How long the PUT may take: 30 s, plus 1 s per 256 KiB, as if the line sent at
// least 256 KiB a second (about 14 minutes for 200 MiB). fetch cannot tell a slow line from a dead one.
const UPLOAD_BASE_TIMEOUT_MS = 30_000
const UPLOAD_MINIMUM_BYTES_PER_SECOND = 262_144

const OK = 200
// The signed address expired (it is valid 300 s): asking for a new one fixes it.
const FORBIDDEN = 403

/**
 * A folder reached through the web app's API.
 *
 * The API creates a folder or a document inside any parent id, even one that
 * does not exist or is in the trash, where the user never sees it, and moves
 * one there too. So `createFolder`, `upload` and `Document#moveTo` check first
 * that the folder is still among the library's folders
 * (`validateIsStillInTheCloud`).
 *
 * @example
 * const books = await account.fileSystem.findFolderByPath('/Books')
 * const novels = await books.createFolder('Novels')
 * const dune = await novels.upload(file, { name: 'Dune', onProgress })
 */
export class Folder extends BaseApi.Folder {
  static name = 'WebApi.Folder'

  /** @type {FileSystem} */
  #fileSystem
  /** @type {GraphqlClient} */
  #graphqlClient
  /** @type {Logger} */
  #logger

  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id, never empty; `'root'` for the top level
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.parentId the folder it is in, or null at the top level
   * @param {FileSystem} attributes.fileSystem the library it is in
   * @param {GraphqlClient} attributes.graphqlClient runs its operations, and sends the files it uploads to storage
   * @param {Logger} attributes.logger
   * @throws {BaseApi.ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, parentId, fileSystem, graphqlClient, logger }) {
    super({ id, name, parentId })
    this.#fileSystem = fileSystem
    this.#graphqlClient = graphqlClient
    this.#logger = logger
  }

  /**
   * The folder the web API answered. A parent of `"root"` (as `CreateFolder`
   * echoes it) is the top level, so it becomes null, as reads give it.
   *
   * @param {FolderNode} node
   * @param {object} library
   * @param {FileSystem} library.fileSystem the library it is in
   * @param {GraphqlClient} library.graphqlClient runs its operations, and sends the files it uploads to storage
   * @param {Logger} library.logger
   * @returns {Folder}
   */
  static fromNode ({ id, name, parentId }, { fileSystem, graphqlClient, logger }) {
    return new Folder({ id, name, parentId: parentId === TOP_LEVEL_ID ? null : parentId, fileSystem, graphqlClient, logger })
  }

  /**
   * Creates a folder inside this one, with `CreateFolder`. Unless this is the
   * top level, it first checks that this folder is still among the library's
   * folders (`listFolders`), so not deleted or in the trash: the API would
   * create the new folder there anyway, out of the user's sight. The file
   * system remembers the new folder, so it is found, and can be created in or
   * uploaded into, before the cloud's listing shows it.
   *
   * @param {string} name the new folder's name, never empty
   * @returns {Promise<Folder>} the new folder
   * @throws {BaseApi.ArgumentError} when the name is empty, or this folder is no longer in the cloud; nothing is sent
   * @throws {ProtocolError} when the answer is not a folder with that name inside this one
   * @throws {import('./errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async createFolder (name) {
    this.#validateNameIsNotBlank(name, `create folder inside ${this.id}`)
    await this.validateIsStillInTheCloud(`create folder inside ${this.id}`)

    const created = await this.#graphqlClient.run(Operations.CreateFolder, { name, parentId: this.id })
    this.#validateAnswerIsTheNewFolder(created, name)

    this.#logger.info(`created folder ${created.id} inside ${this.id}`, LOG_CONTEXT)
    const folder = Folder.fromNode(created, { fileSystem: this.#fileSystem, graphqlClient: this.#graphqlClient, logger: this.#logger })
    this.#fileSystem.rememberCreatedFolder(folder)
    return folder
  }

  /**
   * Sends a PDF or an EPUB to this folder as a new document, in three steps:
   * `GenerateUploadUrl` hands out a signed storage address, the file is PUT
   * there (through the GraphQL client's `HttpClient`, as it is not an
   * operation, without the web session, with a timeout
   * that grows with the file's size), and `CompleteUpload` makes it a
   * document named `name`.
   *
   * The API checks almost nothing: it accepts a file of any type, and puts
   * the document under a parent that does not exist, out of the user's sight.
   * So, before any request, the file must be a PDF or EPUB (by its `type`),
   * not empty, start with the bytes of its format, and be at most
   * `WebApi.FILE_SIZE_LIMIT`; the name must not be blank; and, unless this is
   * the top level, this folder must still be among the library's folders.
   *
   * The document is not read back: `CompleteUpload` answering its id is the
   * cloud's confirmation. It is readable about a second later, so a caller
   * that looks it up right away may not find it yet.
   *
   * @param {Blob} file a PDF (`application/pdf`) or EPUB (`application/epub+zip`), by its `type`
   * @param {UploadOptions} [options] `name`: the document's name (the file's
   *   own without its extension unless given); `onProgress`: called with 0
   *   before the file is sent and 1 once the document is made (how much of
   *   the file is sent is not reported yet)
   * @returns {Promise<Document>} the new document, able to act
   * @throws {FileTooLargeError} with `size` and `limit` when the file is over
   *   the cloud's limit; nothing is sent
   * @throws {BaseApi.ArgumentError} when the file is not a PDF or EPUB, is
   *   empty or does not start like one, the name is blank, or this folder is
   *   no longer in the cloud; nothing is sent
   * @throws {ProtocolError} when the storage address is not an HTTPS address
   *   on the storage host, storage answers a status other than 200, 403 or
   *   5xx, or an answer is not what the API answers
   * @throws {NetworkError} on no answer, a timeout, HTTP 5xx, or an expired
   *   storage address (HTTP 403)
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async upload (file, { name = Folder.#nameOfFile(file), onProgress = () => {} } = {}) {
    const action = `upload into ${this.id}`
    const format = FORMATS.get(file.type)
    this.#validateFileIsAPdfOrAnEpub(format, action)
    this.#validateFileIsNotEmpty(file, action)
    await this.#validateFileStartsLikeItsFormat(file, format, action)
    this.#validateFileIsWithinTheSizeLimit(file, action)
    this.#validateNameIsNotBlank(name, action)
    this.#logger.info(`${action}: ${file.size} bytes (${format.extension})`, LOG_CONTEXT)
    await this.validateIsStillInTheCloud(action)

    const contentType = file.type
    const { uploadUrl, gcsPath, uploadToken } = await this.#graphqlClient.run(Operations.GenerateUploadUrl, { contentType, contentLength: file.size })
    const address = this.#validateAddressIsAnHttpsAddress(uploadUrl, action)
    this.#validateAddressIsOnTheStorageHost(address, action)

    onProgress(0)
    await this.#putTheFile({ uploadUrl, host: address.host, file, contentType })
    const id = await this.#graphqlClient.run(Operations.CompleteUpload, {
      gcsPath, uploadToken, fileName: `${name}.${format.extension}`, contentType, parentId: this.id
    })
    onProgress(1)

    this.#logger.info(`uploaded document ${id} into ${this.id}`, LOG_CONTEXT)
    const folderId = this.id === TOP_LEVEL_ID ? null : this.id
    return new Document({ id, name, folderId, inTrash: false, graphqlClient: this.#graphqlClient, logger: this.#logger })
  }

  /**
   * Checks this folder is still among the library's folders (`listFolders`,
   * which counts a folder created through the same file system before the
   * cloud lists it), so neither deleted nor in the trash, before anything is
   * written into it:
   * the API writes under any parent id, even a missing or trashed one, out of
   * the user's sight. The top level is always there, so nothing is read for
   * it. `createFolder`, `upload` and `Document#moveTo` call it first.
   *
   * @param {string} action what is about to be written, for the log, with
   *   ids only (`'move document 9f1c… into c044…'`)
   * @returns {Promise<void>}
   * @throws {BaseApi.ArgumentError} when the folder is no longer in the cloud
   * @throws {ProtocolError} when the list of folders is not what the API answers
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {import('./errors.js').AccessLostError} when the web session cannot be renewed
   */
  async validateIsStillInTheCloud (action) {
    if (this.id === TOP_LEVEL_ID) return

    const folders = await this.#fileSystem.listFolders()
    if (folders.some(({ id }) => id === this.id)) return

    this.#logger.warn(`${action}: the folder is no longer in the cloud`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`folder ${this.id} is no longer in the cloud`)
  }

  // Without the web session: the signed address, sent exactly as answered, is the only key storage needs.
  async #putTheFile ({ uploadUrl, host, file, contentType }) {
    const label = `storage PUT ${host}`
    const timeoutMs = UPLOAD_BASE_TIMEOUT_MS + Math.ceil(file.size / UPLOAD_MINIMUM_BYTES_PER_SECOND) * 1000
    const { status } = await this.#graphqlClient.httpClient.send({ label, url: uploadUrl, method: 'PUT', body: file, contentType, credentials: 'omit', timeoutMs })
    this.#validateStorageKeptTheFile(status, label)
  }

  // A File's own name without its extension; a Blob has none.
  static #nameOfFile ({ name = '' }) {
    return name.replace(/\.[^.]*$/, '')
  }

  // The API would accept any type, and the tablet could not open it (DL-3).
  #validateFileIsAPdfOrAnEpub (format, action) {
    if (format) return

    this.#logger.warn(`${action}: the file is not a PDF or an EPUB`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`${action}: the file is not a PDF or an EPUB`)
  }

  // The API answers an empty file with HTTP 400.
  #validateFileIsNotEmpty (file, action) {
    if (file.size > 0) return

    this.#logger.warn(`${action}: the file is empty`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`${action}: the file is empty`)
  }

  // Only catches a caller that gave the wrong type: telling formats apart is the document library's job.
  async #validateFileStartsLikeItsFormat (file, { extension, signature }, action) {
    const firstBytes = new Uint8Array(await file.slice(0, signature.length).arrayBuffer())
    if ([...signature].every((character, index) => firstBytes[index] === character.charCodeAt(0))) return

    this.#logger.warn(`${action}: the file does not start like a ${extension}`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`${action}: the file does not start like a ${extension}`)
  }

  // Refused before anything is sent, with both numbers for the user (DL-18, PE-3).
  #validateFileIsWithinTheSizeLimit ({ size }, action) {
    if (size <= FILE_SIZE_LIMIT) return

    const message = `${action}: the file is ${size} bytes; the cloud accepts up to ${FILE_SIZE_LIMIT}`
    this.#logger.warn(message, LOG_CONTEXT)
    throw new FileTooLargeError(message, { size, limit: FILE_SIZE_LIMIT })
  }

  // The API answers an empty name with a generic server error, and would show a blank one as is.
  #validateNameIsNotBlank (name, action) {
    if (name.trim() !== '') return

    this.#logger.warn(`${action}: the name is blank`, LOG_CONTEXT)
    throw new BaseApi.ArgumentError(`${action}: the name is blank`)
  }

  #validateAnswerIsTheNewFolder (created, name) {
    if (created.name === name && created.parentId === this.id) return

    const message = `graphql CreateFolder: the answer is not the new folder inside ${this.id}`
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }

  // The HttpClient already turned no answer, a timeout, 5xx and 404 into errors.
  #validateStorageKeptTheFile (status, label) {
    if (status === OK) return

    const message = `${label}: HTTP ${status}`
    if (status === FORBIDDEN) {
      this.#logger.warn(message, LOG_CONTEXT)
      throw new NetworkError(message)
    }
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }

  // The address is a secret: neither rule's message holds more than its host (SE-5).
  #validateAddressIsAnHttpsAddress (uploadUrl, action) {
    const address = URL.canParse(uploadUrl) ? new URL(uploadUrl) : null
    if (address?.protocol === 'https:') return address

    const message = `${action}: unexpected answer (uploadUrl is not an HTTPS address)`
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }

  // As the event stream's host: a new storage host is noticed, and granted on purpose.
  #validateAddressIsOnTheStorageHost ({ host }, action) {
    if (host === STORAGE_HOST) return

    const message = `${action}: storage is on a host YoLeo may not reach (${host})`
    this.#logger.error(message, LOG_CONTEXT)
    throw new ProtocolError(message)
  }
}
