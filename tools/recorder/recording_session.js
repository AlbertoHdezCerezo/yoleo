import { Logger, MemoryLogStore } from '../../src/lib/logging/index.js'
import { Account } from '../../src/lib/remarkable_cloud/web_api/account.js'
import { AccessLostError } from '../../src/lib/remarkable_cloud/web_api/errors.js'
import { GraphqlClient } from '../../src/lib/remarkable_cloud/web_api/graphql/client.js'
import { HttpClient } from '../../src/lib/remarkable_cloud/web_api/http/client.js'
import { Session } from '../../src/lib/remarkable_cloud/web_api/session.js'
import { scenarioFiles } from '../../test/support/remarkable_cloud/scenarios/files.js'
import { runScenario } from '../../test/support/remarkable_cloud/scenarios/index.js'
import { sanitiseRecording } from '../../test/support/remarkable_cloud/sanitise_recording.js'
import { RecordingFetch } from './recording_fetch.js'
import {
  FolderSnapshot,
  RecordingWorkspace,
  SafeguardError,
  WriteGuard,
  accountFingerprint,
  findTestFolder,
  validateIsTheRecordedAccount
} from './safeguards.js'

/** @typedef {import('../../test/support/remarkable_cloud/scenarios/index.js').Scenario} Scenario */

/**
 * Records scenarios against the cloud signed in to this browser, each one
 * behind every safeguard, and gives back its recording, sanitised:
 * 1. the account must be the one `account.local.json` names;
 * 2. a snapshot of the folders outside the one `/YoLeo-test`;
 * 3. a workspace inside `/YoLeo-test`;
 * 4. the scenario, through the `WriteGuard` and a `RecordingFetch`;
 * 5. whatever happened, the workspace removed with everything the run created;
 * 6. the snapshot compared;
 * 7. the recording sanitised, and refused if anything is left in it.
 *
 * It runs in the recorder extension's page, which `record.js` drives. Its
 * logs stay in memory and are never shown.
 *
 * @example
 * const session = new RecordingSession({ fetch: globalThis.fetch })
 * if (await session.isSignedIn()) {
 *   const text = await session.record(uploadPdf, { accountFingerprint })   // upload-pdf.json's text
 * }
 */
export class RecordingSession {
  /** @type {typeof fetch} */
  #fetch

  /**
   * @param {object} options
   * @param {typeof fetch} options.fetch the browser's own, which sends the web login
   */
  constructor ({ fetch }) {
    this.#fetch = fetch
  }

  /**
   * Whether someone is signed in to the web app in this browser, renewing the
   * web session first when it is over, as YoLeo does.
   *
   * @returns {Promise<boolean>}
   * @throws {import('../../src/lib/remarkable_cloud/web_api/errors.js').NetworkError} on no answer, a timeout or HTTP 5xx
   */
  async isSignedIn () {
    try {
      await this.#signedIn()
      return true
    } catch (error) {
      if (error instanceof AccessLostError) return false
      throw error
    }
  }

  /**
   * The fingerprint of the signed-in account's id: what `account.local.json`
   * holds, never the id.
   *
   * @returns {Promise<string>}
   */
  async accountFingerprint () {
    const { account } = await this.#signedIn()
    return accountFingerprint(account.id)
  }

  /**
   * Records one scenario behind every safeguard.
   *
   * @param {Scenario} scenario
   * @param {object} options
   * @param {string} options.accountFingerprint from `account.local.json`: the account recordings are made on
   * @returns {Promise<string>} the text of its recording's file, sanitised
   * @throws {SafeguardError} when a safeguard stops it, a request was refused or got no answer, or the recording still holds a secret
   * @throws {SafeguardError} when the workspace could not be removed: its message names it, to delete by hand
   * @throws {Error} what the scenario threw; the workspace is removed all the same
   */
  async record (scenario, { accountFingerprint: fingerprint }) {
    const { account, graphqlClient } = await this.#signedIn()
    const { fileSystem } = account
    await validateIsTheRecordedAccount(account, fingerprint)
    const testFolder = await findTestFolder(fileSystem)
    const before = await FolderSnapshot.take(fileSystem, testFolder.id)
    const workspaceName = `Recording ${scenario.name} ${new Date().toISOString()}`
    const workspace = await RecordingWorkspace.create(testFolder, workspaceName)

    const recordingFetch = new RecordingFetch(this.#fetch)
    const guard = new WriteGuard({ fetch: recordingFetch.fetch, workspaceId: workspace.id })
    const failure = await runScenario(scenario, {
      fetch: guard.fetch,
      logger: memoryLogger(),
      workspaceId: workspace.id,
      files: scenarioFiles()
    }).then(() => null, (error) => error)

    await this.#remove(workspace, workspaceName, { fileSystem, graphqlClient, createdIds: guard.createdIds })
    ;(await FolderSnapshot.take(fileSystem, testFolder.id)).validateIsUnchangedSince(before)

    if (failure) throw failure
    if (guard.refusals > 0) throw new SafeguardError(`${guard.refusals} request(s) refused by the safeguards`)
    if (recordingFetch.failedRequests > 0) throw new SafeguardError(`${recordingFetch.failedRequests} request(s) got no answer: record again`)

    const recordedAt = new Date().toISOString().slice(0, 10)
    const { recording, leaks } = sanitiseRecording({ scenario: scenario.name, recordedAt, workspaceId: workspace.id, exchanges: recordingFetch.exchanges })
    if (leaks.length > 0) throw new SafeguardError(`not saved, the recording still holds: ${leaks.join('; ')}`)
    return `${JSON.stringify(recording, null, 2)}\n`
  }

  // Names the workspace when it could not be removed: it is the run's own, and must be deleted by hand.
  async #remove (workspace, name, clients) {
    try {
      await workspace.remove(clients)
    } catch (error) {
      throw new SafeguardError(`the run's workspace was not removed (${error.name}): delete "/YoLeo-test/${name}" by hand`, { cause: error })
    }
  }

  // The signed-in account, through clients that send with the browser's web login.
  async #signedIn () {
    const logger = memoryLogger()
    const httpClient = new HttpClient({ logger, fetch: this.#fetch })
    const graphqlClient = new GraphqlClient({ httpClient, session: new Session({ httpClient, logger }), logger })
    return { account: await Account.fetchSignedIn({ graphqlClient, logger }), graphqlClient }
  }
}

const memoryLogger = () => new Logger({ store: new MemoryLogStore() })
