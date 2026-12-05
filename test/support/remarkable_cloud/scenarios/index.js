import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { connect } from './connect.js'
import { connectivity } from './connectivity.js'
import { createFolder } from './create_folder.js'
import { deleteDocument } from './delete.js'
import { events } from './events.js'
import { findDocuments } from './find_documents.js'
import { listFolders } from './list_folders.js'
import { move } from './move.js'
import { rename } from './rename.js'
import { trash } from './trash.js'
import { uploadEpub } from './upload_epub.js'
import { uploadPdf } from './upload_pdf.js'

/** @typedef {import('../../../../src/lib/logging/logger.js').Logger} Logger */
/** @typedef {import('./files.js').ScenarioFiles} ScenarioFiles */

/**
 * @typedef {object} ScenarioContext what a scenario gets
 * @property {import('../../../../src/lib/remarkable_cloud/web_api/account.js').Account} account the signed-in account
 * @property {import('../../../../src/lib/remarkable_cloud/web_api/folder.js').Folder} workspace
 *   the folder the recorder created for the run inside `/YoLeo-test`: every write stays inside it
 * @property {ScenarioFiles} files the files to download
 * @property {typeof fetch} fetch what the account sends with, for an API of its own (`EventsApi`)
 * @property {Logger} logger
 */

/**
 * @typedef {object} Scenario one thing a user does with the library, run
 *   once against the real cloud by the recorder, and against its recording
 *   by the specs
 * @property {string} name its recording's name (`'upload-pdf'`)
 * @property {(context: ScenarioContext) => Promise<object>} run does it, and returns what the specs check
 */

/** @type {Scenario[]} every scenario, in the order the recorder lists them */
export const SCENARIOS = [
  connect,
  connectivity,
  listFolders,
  createFolder,
  uploadPdf,
  uploadEpub,
  rename,
  move,
  trash,
  deleteDocument,
  findDocuments,
  events
]

/**
 * Runs a scenario as the recorder and the specs both do: connects with
 * `fetch`, finds the workspace among the library's folders, and runs it.
 *
 * @param {Scenario} scenario
 * @param {object} options
 * @param {typeof fetch} options.fetch sends every request: the real cloud's, recorded, or a replay
 * @param {Logger} options.logger
 * @param {string} options.workspaceId the folder the recorder created for the run
 * @param {ScenarioFiles} options.files
 * @returns {Promise<object>} what the scenario returns
 * @throws {Error} when the workspace is not among the library's folders, and what the scenario throws
 */
export async function runScenario (scenario, { fetch, logger, workspaceId, files }) {
  const account = await WebApi.connect({ logger, fetch })
  const workspace = (await account.fileSystem.listFolders()).find(({ id }) => id === workspaceId)
  if (!workspace) throw new Error(`${scenario.name}: the workspace is not among the library's folders`)

  return scenario.run({ account, workspace, files, fetch, logger })
}
