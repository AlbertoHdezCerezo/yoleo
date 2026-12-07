import * as Operations from '../../src/lib/remarkable_cloud/web_api/graphql/operations/index.js'

/** @typedef {import('../../src/lib/remarkable_cloud/web_api/account.js').Account} Account */
/** @typedef {import('../../src/lib/remarkable_cloud/web_api/file_system.js').FileSystem} FileSystem */
/** @typedef {import('../../src/lib/remarkable_cloud/web_api/folder.js').Folder} Folder */
/** @typedef {import('../../src/lib/remarkable_cloud/web_api/graphql/client.js').GraphqlClient} GraphqlClient */

/** The folder every recording writes inside, at the top level of the library. */
const TEST_FOLDER_NAME = 'YoLeo-test'

const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'

/** The hosts PROTOCOL.md names (SE-6): a request to any other is refused. */
const CLOUD_HOSTS = ['app.remarkable.com', 'auth.remarkable.com', 'storage.googleapis.com', 'web.eu.tectonic.remarkable.com']

const TRASH_ID = 'trash'

/** What every workspace's name starts with: the recorder finds its own leftovers by it, inside `/YoLeo-test` only. */
const WORKSPACE_PREFIX = 'Recording '

/** The waits before each look for a new workspace among the folders: the cloud lists a new folder a moment later. */
const LISTED_WAITS_MS = [1000, 2000, 4000, 8000, 15_000, 30_000, 60_000]

/** How long the workspace stays in the trash before each delete: deleting right after a move to the trash may miss it. */
const DELETE_WAIT_MS = 5000
const DELETE_ATTEMPTS = 3

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Raised when a safeguard stops a recording. Its message names what went
 * wrong, never an id, a name, an address or the account (SE-5, SH-6).
 */
export class SafeguardError extends Error {
  /**
   * @param {string} message
   * @param {{ cause?: unknown }} [options]
   */
  constructor (message, options) {
    super(message, options)
    this.name = 'SafeguardError'
  }
}

/**
 * The SHA-256 of an account's id, in hex: what `account.local.json` holds,
 * so the recorder checks the account without the id being written anywhere.
 *
 * @param {string} accountId the account's `sub`
 * @returns {Promise<string>}
 */
export async function accountFingerprint (accountId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(accountId))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Stops unless the signed-in account is the one recordings are made on.
 *
 * @param {Account} account the signed-in account
 * @param {string | undefined} fingerprint from `account.local.json`; undefined when there is none
 * @returns {Promise<void>}
 * @throws {SafeguardError} with no fingerprint, or another account signed in
 */
export async function validateIsTheRecordedAccount (account, fingerprint) {
  if (!fingerprint) throw new SafeguardError('no account.local.json: set the account up first')
  if (await accountFingerprint(account.id) !== fingerprint) throw new SafeguardError('another account is signed in')
}

/**
 * The one top-level folder named `YoLeo-test`, where every recording writes.
 *
 * @param {FileSystem} fileSystem
 * @returns {Promise<Folder>}
 * @throws {SafeguardError} when there is none, or more than one
 */
export async function findTestFolder (fileSystem) {
  const candidates = (await fileSystem.listFolders()).filter(({ name, parentId }) => name === TEST_FOLDER_NAME && parentId === null)
  if (candidates.length !== 1) throw new SafeguardError(`expected one top-level /${TEST_FOLDER_NAME} folder, found ${candidates.length}`)
  return candidates[0]
}

/**
 * The library's folders outside `/YoLeo-test`, by id, name and parent: taken
 * before and after a run, they must be the same. Folders only, never
 * documents (SH-6); held in memory, never shown.
 *
 * @example
 * const before = await FolderSnapshot.take(fileSystem, testFolder.id)
 * // … the run …
 * (await FolderSnapshot.take(fileSystem, testFolder.id)).validateIsUnchangedSince(before)
 */
export class FolderSnapshot {
  /** @type {Map<string, string>} id → name and parent */
  #folders

  /** @param {Map<string, string>} folders id → name and parent */
  constructor (folders) {
    this.#folders = folders
  }

  /**
   * @param {FileSystem} fileSystem
   * @param {string} testFolderId `/YoLeo-test`'s id: it and everything inside it are left out
   * @returns {Promise<FolderSnapshot>}
   */
  static async take (fileSystem, testFolderId) {
    const folders = await fileSystem.listFolders()
    const parents = new Map(folders.map(({ id, parentId }) => [id, parentId]))
    const outside = folders.filter(({ id }) => !isInside(id, testFolderId, parents))
    return new FolderSnapshot(new Map(outside.map(({ id, name, parentId }) => [id, JSON.stringify([name, parentId])])))
  }

  /**
   * @param {FolderSnapshot} before the snapshot taken before the run
   * @throws {SafeguardError} when a folder outside `/YoLeo-test` was added, changed, moved or removed
   */
  validateIsUnchangedSince (before) {
    const ids = new Set([...this.#folders.keys(), ...before.#folders.keys()])
    const changed = [...ids].filter((id) => this.#folders.get(id) !== before.#folders.get(id)).length
    if (changed > 0) throw new SafeguardError(`${changed} folder(s) outside /${TEST_FOLDER_NAME} changed during the run`)
  }
}

// Whether the folder is the test folder or inside it; `seen` stops a cycle of parents.
function isInside (id, testFolderId, parents, seen = new Set()) {
  if (id === testFolderId) return true
  if (!parents.has(id) || seen.has(id)) return false
  return isInside(parents.get(id), testFolderId, parents, new Set([...seen, id]))
}

/**
 * Wraps `fetch` so a run only writes inside its workspace, on items it
 * created there, and only reads folders and its own documents (SH-6): every
 * GraphQL operation is checked before it is sent, against an allowlist, and a
 * request to a host PROTOCOL.md does not name is refused (SE-6). A refused
 * request is never sent; the run is then marked failed.
 *
 * | Operation | Allowed when |
 * |---|---|
 * | `User`, `LibraryGeneration`, `Folders`, `GenerateUploadUrl` | always: they read no document, or write nothing |
 * | `Document` | the id is an item the run created |
 * | `CreateFolder`, `CompleteUpload` | the parent is the workspace or a folder the run created |
 * | `RenameFile`, `DeleteFilesRecursively` | every id is an item the run created |
 * | `MoveFiles` | every id is an item the run created, into the workspace, one of its folders or the trash |
 * | any other | never |
 *
 * @example
 * const guard = new WriteGuard({ fetch: recording.fetch, workspaceId })
 * await runScenario(scenario, { fetch: guard.fetch, … })
 * guard.refusals      // 0 when every request was allowed
 * guard.createdIds    // what the run created, for the clean-up
 */
export class WriteGuard {
  /** @type {typeof fetch} */
  #fetch
  /** @type {string} */
  #workspaceId
  /** @type {Set<string>} the folders and documents the run created */
  #created = new Set()
  #refusals = 0

  /**
   * @param {object} options
   * @param {typeof fetch} options.fetch sends what is allowed
   * @param {string} options.workspaceId the folder created for the run
   */
  constructor ({ fetch, workspaceId }) {
    this.#fetch = fetch
    this.#workspaceId = workspaceId
  }

  /** @type {typeof fetch} sends what is allowed, refuses the rest */
  get fetch () {
    return (url, init) => this.#send(url, init)
  }

  /** @type {number} how many requests were refused */
  get refusals () {
    return this.#refusals
  }

  /** @type {string[]} the ids of the folders and documents the run created, as the cloud answered them */
  get createdIds () {
    return [...this.#created]
  }

  async #send (url, init = {}) {
    try {
      this.#validateHostIsTheCloud(url)
      if (url === GRAPHQL_URL) JSON.parse(init.body).forEach((operation) => this.#validateOperationIsAllowed(operation))
    } catch (error) {
      this.#refusals += 1
      throw error
    }

    // Called unbound: the browser's fetch refuses any `this` but the global one.
    const fetch = this.#fetch
    const response = await fetch(url, init)
    // An answer that is not JSON creates nothing: the library reports it as it would without the guard.
    if (url === GRAPHQL_URL) this.#rememberCreated(await response.clone().json().catch(() => null))
    return response
  }

  #validateHostIsTheCloud (url) {
    if (!CLOUD_HOSTS.includes(new URL(url).host)) throw new SafeguardError('a request to a host outside the reMarkable cloud was refused')
  }

  #validateOperationIsAllowed ({ operationName, variables }) {
    const owned = (id) => id === this.#workspaceId || this.#created.has(id)
    const created = (ids) => ids.every((id) => this.#created.has(id))
    const rules = {
      User: () => true,
      LibraryGeneration: () => true,
      Folders: () => true,
      GenerateUploadUrl: () => true,
      Document: () => this.#created.has(variables.id),
      CreateFolder: () => owned(variables.input.parentId),
      CompleteUpload: () => owned(variables.input.parentId),
      RenameFile: () => created(variables.ids),
      DeleteFilesRecursively: () => created(variables.ids),
      MoveFiles: () => created(variables.ids) && (owned(variables.input.parent) || variables.input.parent === TRASH_ID)
    }
    if (!(rules[operationName]?.() ?? false)) throw new SafeguardError(`${operationName} on an item the run did not create was refused`)
  }

  #rememberCreated (answers) {
    ;[answers].flat().forEach((answer) => {
      const data = answer?.data ?? {}
      ;[data.createFolder?.id, data.completeUpload]
        .filter((id) => typeof id === 'string')
        .forEach((id) => this.#created.add(id))
    })
  }
}

/**
 * The folder the recorder creates for a run inside `/YoLeo-test`, and its
 * removal: what the run created is deleted, then the workspace itself, by
 * the id it got when it was created, so a run that failed half-way leaves
 * nothing behind.
 *
 * @example
 * await RecordingWorkspace.trashLeftovers({ testFolder, fileSystem, graphqlClient })
 * const workspace = await RecordingWorkspace.create({ testFolder, graphqlClient, scenarioName: 'upload-pdf' })
 * await workspace.remove({ fileSystem, graphqlClient, createdIds: guard.createdIds })
 */
export class RecordingWorkspace {
  /** @type {string} */
  #id
  /** @type {string} */
  #name

  /**
   * @param {string} id the folder's id, as the cloud answered it
   * @param {string} name its name
   */
  constructor (id, name) {
    this.#id = id
    this.#name = name
  }

  /**
   * Creates the run's workspace inside `/YoLeo-test`, named
   * `Recording <scenario> <time>`, and waits until the cloud lists it: a new
   * folder is listed a moment later, and the scenario finds its workspace
   * among the folders. It reads `Folders` itself, as the file system that
   * created the workspace lists it before the cloud does.
   *
   * @param {object} options
   * @param {Folder} options.testFolder `/YoLeo-test`
   * @param {GraphqlClient} options.graphqlClient reads what the cloud lists
   * @param {string} options.scenarioName
   * @returns {Promise<RecordingWorkspace>}
   * @throws {SafeguardError} when the cloud still does not list it after two minutes: it is lagging, record later
   */
  static async create ({ testFolder, graphqlClient, scenarioName }) {
    const name = `${WORKSPACE_PREFIX}${scenarioName} ${new Date().toISOString()}`
    const folder = await testFolder.createFolder(name)
    const workspace = new RecordingWorkspace(folder.id, name)
    await workspace.#waitUntilListed(graphqlClient)
    return workspace
  }

  /**
   * Moves to the trash every workspace an earlier run left inside
   * `/YoLeo-test` (a run that stopped half-way, or a cloud that lagged):
   * the folders there whose name starts with `Recording `. One the cloud
   * refuses to move yet is left for the next run.
   *
   * @param {object} options
   * @param {Folder} options.testFolder `/YoLeo-test`
   * @param {FileSystem} options.fileSystem lists the folders
   * @param {GraphqlClient} options.graphqlClient moves them
   * @returns {Promise<number>} how many were moved to the trash
   */
  static async trashLeftovers ({ testFolder, fileSystem, graphqlClient }) {
    const leftovers = (await fileSystem.listFolders())
      .filter(({ parentId, name }) => parentId === testFolder.id && name.startsWith(WORKSPACE_PREFIX))
      .map(({ id, name }) => new RecordingWorkspace(id, name))

    // A refusal only leaves it for the next run: it holds nothing but what an earlier run created.
    return leftovers.reduce(async (previous, workspace) => (await previous) + await workspace.#moveToTheTrash(graphqlClient).then(() => 1, () => 0), Promise.resolve(0))
  }

  /** @type {string} */
  get id () {
    return this.#id
  }

  /** @type {string} where it is: `/YoLeo-test/Recording <scenario> <time>` */
  get path () {
    return `/${TEST_FOLDER_NAME}/${this.#name}`
  }

  /**
   * Deletes every document the run created that is still in the cloud (in
   * the workspace or in the trash), then moves the workspace to the trash and
   * deletes it with everything left in it, until it is gone.
   *
   * @param {object} clients
   * @param {FileSystem} clients.fileSystem reads and deletes the documents the run created
   * @param {GraphqlClient} clients.graphqlClient trashes and deletes the workspace
   * @param {string[]} clients.createdIds what the run created (`WriteGuard#createdIds`)
   * @returns {Promise<void>}
   * @throws {SafeguardError} when the workspace is still there after three attempts: delete it by hand
   */
  async remove ({ fileSystem, graphqlClient, createdIds }) {
    const documents = await fileSystem.findDocumentsByIds(createdIds)
    await documents.filter(Boolean).reduce((previous, document) => previous.then(() => document.delete()), Promise.resolve())

    await this.#moveToTheTrash(graphqlClient)
    await this.#deleteUntilGone(graphqlClient)
  }

  // Sent as it is: the library's MoveFiles reads a document back, and this is a folder.
  async #moveToTheTrash (graphqlClient) {
    const response = await graphqlClient.httpClient.send({
      label: 'graphql MoveFiles',
      url: GRAPHQL_URL,
      method: 'POST',
      body: Operations.MoveFiles.bodyFor({ ids: [this.#id], newParentId: TRASH_ID })
    })
    const [answer] = await response.json()
    if (answer?.errors?.length) throw new SafeguardError('the cloud refused to move the run\'s workspace to the trash: delete it by hand')
  }

  async #waitUntilListed (graphqlClient, [waitMs, ...waits] = LISTED_WAITS_MS) {
    await wait(waitMs)
    if (await this.#isStillThere(graphqlClient)) return
    if (waits.length === 0) throw new SafeguardError('the cloud does not list the run\'s workspace yet: it is lagging, record again later')
    return this.#waitUntilListed(graphqlClient, waits)
  }

  async #deleteUntilGone (graphqlClient, attempt = 1) {
    await wait(DELETE_WAIT_MS)
    await graphqlClient.run(Operations.DeleteFilesRecursively, { ids: [this.#id] })
    await wait(DELETE_WAIT_MS)
    if (!await this.#isStillThere(graphqlClient)) return
    if (attempt === DELETE_ATTEMPTS) throw new SafeguardError(`the run's workspace is still in the trash after ${DELETE_ATTEMPTS} attempts: delete it by hand`)
    return this.#deleteUntilGone(graphqlClient, attempt + 1)
  }

  // Whether `Folders` lists it, in the trash or not: `listFolders` would leave a
  // trashed folder out, and list one its file system created before the cloud does.
  async #isStillThere (graphqlClient) {
    const pages = await graphqlClient.runAllPages(Operations.Folders, { limit: Operations.Folders.PAGE_SIZE })
    return pages.some(({ nodes }) => nodes.some(({ id }) => id === this.#id))
  }
}
