import { randomUUID } from 'node:crypto'
import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'

/** @typedef {import('../../../src/lib/logging/logger.js').Logger} Logger */
/** @typedef {import('../../../src/lib/remarkable_cloud/base_api/folder.js').UploadOptions} UploadOptions */

/**
 * @typedef {object} FolderRecord a folder as the fake cloud holds it
 * @property {string} id made by the cloud
 * @property {string} name
 * @property {string | null} parentId the folder it is in, or null at the top level
 */

/**
 * @typedef {object} DocumentRecord a document as the fake cloud holds it
 * @property {string} id made by the cloud
 * @property {string} name
 * @property {string | null} folderId the folder it is in, or null at the top level
 * @property {Blob} file the file it was made from
 */

/** How FakeApi's AccessLostError says the cloud is signed out, in WebApi's words. */
const SIGNED_OUT = 'signed-out'

/** FakeApi's id for the top level; its items have `parentId` or `folderId` null, as BaseApi says. */
const TOP_LEVEL_ID = 'root'

/** What the web app calls the top level. */
const TOP_LEVEL_NAME = 'My files'

/** The largest file the fake cloud accepts unless told otherwise, in bytes: 100 MiB. */
const DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024

/** A made-up e-mail address, never a real account (SE-5). */
const DEFAULT_EMAIL = 'reader@example.com'

const PATH_SEPARATOR = '/'

// What `Folder#upload` reports to `onProgress`: half the file sent, then the document made.
const HALF_SENT = 0.5
const SENT = 1

/** The cloud did not answer: FakeCloud#goOffline, or a test's FakeCloud#failNext. */
export class NetworkError extends BaseApi.NetworkError {}
NetworkError.prototype.name = 'FakeApi.NetworkError'

/** The fake cloud is signed out (`reason: 'signed-out'`), or a test said so with FakeCloud#failNext. */
export class AccessLostError extends BaseApi.AccessLostError {}
AccessLostError.prototype.name = 'FakeApi.AccessLostError'

/** Only thrown when a test says so with FakeCloud#failNext. */
export class ProtocolError extends BaseApi.ProtocolError {}
ProtocolError.prototype.name = 'FakeApi.ProtocolError'

/** Only thrown when a test says so with FakeCloud#failNext. */
export class CloudRejectedError extends BaseApi.CloudRejectedError {}
CloudRejectedError.prototype.name = 'FakeApi.CloudRejectedError'

/** A file over FakeCloud#maxFileSize, or a test's FakeCloud#failNext. */
export class FileTooLargeError extends BaseApi.FileTooLargeError {}
FileTooLargeError.prototype.name = 'FakeApi.FileTooLargeError'

/** Only thrown when a test says so with FakeCloud#failNext. */
export class DocumentGoneError extends BaseApi.DocumentGoneError {}
DocumentGoneError.prototype.name = 'FakeApi.DocumentGoneError'

/**
 * The state of a fake reMarkable cloud, plain and in memory: what FakeApi
 * reads and writes, for a test to look into and to make fail. One per test.
 *
 * @example
 * const cloud = new FakeCloud({ folders: ['/YoLeo/Books'] })
 * cloud.folders                 // [{ id, name: 'YoLeo', parentId: null }, { id, name: 'Books', parentId: <YoLeo's id> }]
 * cloud.failNext('Folder#upload', new FakeApi.NetworkError('the cloud did not answer'))
 * cloud.goOffline()             // every call → FakeApi.NetworkError, until goOnline()
 * cloud.signOut()               // every call → FakeApi.AccessLostError, reason 'signed-out', until signIn()
 */
export class FakeCloud {
  /** @type {FolderRecord[]} */
  #folders = []
  /** @type {DocumentRecord[]} */
  #documents = []
  /** @type {Array<{ member: string, error: Error }>} */
  #failures = []
  #offline = false
  #signedOut = false

  /**
   * @param {object} [options]
   * @param {string[]} [options.folders] paths (`'/YoLeo/Books'`) to create, level by level
   * @param {string} [options.email] the account's e-mail address; made up, never a real one (SE-5)
   * @param {number} [options.maxFileSize] the largest file it accepts, in bytes (100 MiB unless given)
   */
  constructor ({ folders = [], email = DEFAULT_EMAIL, maxFileSize = DEFAULT_MAX_FILE_SIZE } = {}) {
    /** @type {string} the account's id, made by the cloud, the same across connections */
    this.accountId = randomUUID()
    /** @type {string} */
    this.email = email
    /** @type {number} the largest file it accepts, in bytes */
    this.maxFileSize = maxFileSize

    folders.forEach((path) => this.#createPath(path))
  }

  /**
   * Every folder in the cloud, oldest first.
   *
   * @type {FolderRecord[]}
   */
  get folders () {
    return [...this.#folders]
  }

  /**
   * Every document in the cloud, oldest first.
   *
   * @type {DocumentRecord[]}
   */
  get documents () {
    return [...this.#documents]
  }

  /**
   * Makes the next call of `member` throw `error` instead of answering, once.
   * Several are queued, and come out in the order given. While the cloud is
   * offline or signed out, calls fail with that and leave the queue as it is.
   *
   * @param {string} member `'Account#checkConnectivity'`, `'FileSystem#listFolders'`,
   *   `'Folder#createFolder'` or `'Folder#upload'`
   * @param {Error} error what the call throws, usually a FakeApi error
   * @returns {void}
   */
  failNext (member, error) {
    this.#failures.push({ member, error })
  }

  /**
   * From now on, every call throws a FakeApi.NetworkError, until `goOnline()`.
   *
   * @returns {void}
   */
  goOffline () {
    this.#offline = true
  }

  /**
   * Undoes `goOffline()`.
   *
   * @returns {void}
   */
  goOnline () {
    this.#offline = false
  }

  /**
   * From now on, every call and `FakeApi.connect` throw a
   * FakeApi.AccessLostError with reason `'signed-out'`, until `signIn()`.
   *
   * @returns {void}
   */
  signOut () {
    this.#signedOut = true
  }

  /**
   * Undoes `signOut()`.
   *
   * @returns {void}
   */
  signIn () {
    this.#signedOut = false
  }

  /**
   * A call of `member` reaching the cloud: FakeApi's classes call it before
   * answering anything; a test makes it fail with `failNext`, `goOffline` or
   * `signOut` instead. Offline comes first, as a real cloud that cannot be reached
   * cannot say it is signed out, then signed out, then a queued failure.
   *
   * @param {string} member the member called (`'Folder#upload'`)
   * @returns {void}
   * @throws {NetworkError} while offline
   * @throws {AccessLostError} with reason `'signed-out'` while signed out
   * @throws {Error} the error queued with `failNext` for this member, if any
   */
  reach (member) {
    if (this.#offline) throw new NetworkError(`${member}: the cloud is offline`)
    if (this.#signedOut) throw new AccessLostError(`${member}: signed out`, { reason: SIGNED_OUT })

    const index = this.#failures.findIndex((failure) => failure.member === member)
    if (index === -1) return

    const [{ error }] = this.#failures.splice(index, 1)
    throw error
  }

  /**
   * Adds a folder, with an id of its own: what `Folder#createFolder` does.
   *
   * @param {string} name
   * @param {string | null} parentId the folder it goes in, or null at the top level
   * @returns {FolderRecord} the new folder
   */
  addFolder (name, parentId) {
    const record = { id: randomUUID(), name, parentId }
    this.#folders.push(record)
    return record
  }

  /**
   * Adds a document, with an id of its own: what `Folder#upload` does.
   *
   * @param {object} attributes
   * @param {string} attributes.name
   * @param {string | null} attributes.folderId the folder it goes in, or null at the top level
   * @param {Blob} attributes.file the file it is made from
   * @returns {DocumentRecord} the new document
   */
  addDocument ({ name, folderId, file }) {
    const record = { id: randomUUID(), name, folderId, file }
    this.#documents.push(record)
    return record
  }

  // Creates each level of the path that is not there yet.
  #createPath (path) {
    path.split(PATH_SEPARATOR)
      .filter((name) => name !== '')
      .reduce((parentId, name) => {
        const existing = this.#folders.find((folder) => folder.parentId === parentId && folder.name === name)
        return (existing ?? this.addFolder(name, parentId)).id
      }, null)
  }
}

/**
 * A document in the fake cloud. Its actions (`rename`, `moveTo`, `trash`,
 * `delete`) are pending: the ticket that needs one implements it.
 */
export class Document extends BaseApi.Document {
  static name = 'FakeApi.Document'
}

/**
 * A folder in the fake cloud.
 *
 * @example
 * const folder = await account.fileSystem.findFolderByPath('/YoLeo')
 * const books = await folder.createFolder('Books')
 * const dune = await books.upload(file, { name: 'Dune', onProgress })
 */
export class Folder extends BaseApi.Folder {
  static name = 'FakeApi.Folder'

  /** @type {FakeCloud} */
  #cloud

  /**
   * @param {object} attributes
   * @param {string} attributes.id the folder's id, never empty; `'root'` for the top level
   * @param {string} attributes.name its visible name, never empty
   * @param {string | null} attributes.parentId the folder it is in, or null at the top level
   * @param {FakeCloud} attributes.cloud the cloud it is in
   * @throws {BaseApi.ArgumentError} when the id or the name is empty
   */
  constructor ({ id, name, parentId, cloud }) {
    super({ id, name, parentId })
    this.#cloud = cloud
  }

  /**
   * Creates a folder inside this one, in `cloud.folders`.
   *
   * @param {string} name the new folder's name, never empty
   * @returns {Promise<Folder>} the new folder
   * @throws {BaseApi.ArgumentError} when the name is empty; nothing is created
   * @throws {NetworkError} while the cloud is offline
   * @throws {AccessLostError} with reason `'signed-out'` while it is signed out
   */
  async createFolder (name) {
    this.#validateNameIsNotEmpty(name)
    this.#cloud.reach('Folder#createFolder')

    const { id, parentId } = this.#cloud.addFolder(name, this.#idAsParent())
    return new Folder({ id, name, parentId, cloud: this.#cloud })
  }

  /**
   * Adds the file to this folder as a new document, in `cloud.documents`,
   * calling `onProgress` with 0.5 and then 1. As with WebApi, the file and
   * the name are checked before the cloud is reached.
   *
   * @param {Blob} file the file
   * @param {UploadOptions} [options] `name`: the document's name (the file's
   *   own without its extension unless given); `onProgress`: called with 0.5,
   *   then 1 once the document is made
   * @returns {Promise<Document>} the new document
   * @throws {FileTooLargeError} when the file is over `cloud.maxFileSize`; nothing is added
   * @throws {BaseApi.ArgumentError} when the name is empty; nothing is added
   * @throws {NetworkError} while the cloud is offline
   * @throws {AccessLostError} with reason `'signed-out'` while it is signed out
   */
  async upload (file, { name = Folder.#nameOfFile(file), onProgress = () => {} } = {}) {
    this.#validateFileIsWithinTheSizeLimit(file)
    this.#validateNameIsNotEmpty(name)
    this.#cloud.reach('Folder#upload')

    onProgress(HALF_SENT)
    const { id, folderId } = this.#cloud.addDocument({ name, folderId: this.#idAsParent(), file })
    onProgress(SENT)
    return new Document({ id, name, folderId, inTrash: false })
  }

  // The parent id of what goes inside: null at the top level, whatever its own id, as BaseApi says.
  #idAsParent () {
    return this.id === TOP_LEVEL_ID ? null : this.id
  }

  // A File's own name without its extension; a Blob has none.
  static #nameOfFile ({ name = '' }) {
    return name.replace(/\.[^.]*$/, '')
  }

  #validateFileIsWithinTheSizeLimit ({ size }) {
    if (size <= this.#cloud.maxFileSize) return

    throw new FileTooLargeError(`upload into ${this.id}: the file is ${size} bytes; the cloud accepts up to ${this.#cloud.maxFileSize}`)
  }

  // Checked before the cloud is reached, so an empty name adds nothing to it.
  #validateNameIsNotEmpty (name) {
    if (name) return

    throw new BaseApi.ArgumentError(`inside ${this.id}: the name is empty`)
  }
}

/**
 * The library of the fake cloud. `findDocumentById` and `findDocumentsByIds`
 * are pending: the ticket that needs one implements it.
 *
 * @example
 * await account.fileSystem.listFolders()             // FakeApi.Folder[] of cloud.folders
 * await account.fileSystem.findFolderByPath('/YoLeo') // BaseApi's, on top of listFolders
 */
export class FileSystem extends BaseApi.FileSystem {
  static name = 'FakeApi.FileSystem'

  /** @type {FakeCloud} */
  #cloud
  /** @type {Folder} */
  #topLevelFolder

  /**
   * @param {object} dependencies
   * @param {FakeCloud} dependencies.cloud the cloud it reads and writes
   * @param {Logger} dependencies.logger
   */
  constructor ({ cloud, logger }) {
    super({ logger })
    this.#cloud = cloud
    this.#topLevelFolder = new Folder({ id: TOP_LEVEL_ID, name: TOP_LEVEL_NAME, parentId: null, cloud })
  }

  /**
   * The top level, as a folder: id `'root'`, named "My files", as WebApi's.
   * Reading it reaches no cloud, so it never fails.
   *
   * @type {Folder}
   */
  get topLevelFolder () {
    return this.#topLevelFolder
  }

  /**
   * Every folder in `cloud.folders`.
   *
   * @returns {Promise<Folder[]>}
   * @throws {NetworkError} while the cloud is offline
   * @throws {AccessLostError} with reason `'signed-out'` while it is signed out
   */
  async listFolders () {
    this.#cloud.reach('FileSystem#listFolders')
    return this.#cloud.folders.map(({ id, name, parentId }) => new Folder({ id, name, parentId, cloud: this.#cloud }))
  }
}

/**
 * The account of the fake cloud. `FakeApi.connect` returns it.
 *
 * @example
 * const account = await FakeApi.connect({ logger, cloud })
 * account.email                     // cloud.email
 * await account.checkConnectivity()
 */
export class Account extends BaseApi.Account {
  static name = 'FakeApi.Account'

  /** @type {FakeCloud} */
  #cloud

  /**
   * @param {object} attributes
   * @param {FakeCloud} attributes.cloud the cloud it is signed in to
   * @param {Logger} attributes.logger
   */
  constructor ({ cloud, logger }) {
    super({ id: cloud.accountId, email: cloud.email, fileSystem: new FileSystem({ cloud, logger }) })
    this.#cloud = cloud
  }

  /**
   * Checks the cloud can be reached.
   *
   * @returns {Promise<void>}
   * @throws {NetworkError} while the cloud is offline
   * @throws {AccessLostError} with reason `'signed-out'` while it is signed out
   */
  async checkConnectivity () {
    this.#cloud.reach('Account#checkConnectivity')
  }
}

/**
 * An in-memory reMarkable cloud for tests, written as one more API next to
 * WebApi: its classes and errors extend BaseApi's, and it passes
 * `behavesLikeAnApi`. The business logic is tested against it, through what
 * BaseApi declares, never against the real cloud. It keeps its folders and
 * documents in a FakeCloud the test looks into and makes fail. See
 * `docs/design/remarkable-cloud.md`, "FakeApi".
 *
 * It implements only what is used; the rest stays pending in
 * `behavesLikeAnApi` until a ticket needs it.
 *
 * @example
 * const cloud = new FakeCloud({ folders: ['/YoLeo'] })
 * const connect = (options) => FakeApi.connect({ ...options, cloud })   // what the code under test gets
 * const account = await connect({ logger })
 * const folder = await account.fileSystem.findFolderByPath('/YoLeo')
 * await folder.upload(blob, { name: 'Dune', onProgress })
 * cloud.documents   // [{ id, name: 'Dune', folderId: folder.id, file: blob }]
 */
export class FakeApi extends BaseApi {
  static name = 'FakeApi'

  static Account = Account
  static FileSystem = FileSystem
  static Folder = Folder
  static Document = Document

  static NetworkError = NetworkError
  static AccessLostError = AccessLostError
  static ProtocolError = ProtocolError
  static CloudRejectedError = CloudRejectedError
  static FileTooLargeError = FileTooLargeError
  static DocumentGoneError = DocumentGoneError

  /**
   * Connects to the account of `cloud`, as `WebApi.connect({ logger })` does
   * to the one signed in to the browser.
   *
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   * @param {FakeCloud} dependencies.cloud the cloud to connect to
   * @returns {Promise<Account>} the account signed in to `cloud`
   * @throws {NetworkError} while the cloud is offline
   * @throws {AccessLostError} with reason `'signed-out'` while it is signed out
   */
  static async connect ({ logger, cloud }) {
    cloud.reach('FakeApi.connect')
    return new Account({ cloud, logger })
  }
}
