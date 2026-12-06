import { settled } from '../../fake_timers.js'
import { replayedCloud } from '../replayed_cloud.js'
import { memoryLogger } from '../web_cloud_stub.js'
import { scenarioFiles } from './files.js'
import { runScenario } from './index.js'

/** @typedef {import('./index.js').Scenario} Scenario */

/**
 * Runs a scenario against its recording, on Jest's fake timers, and checks
 * every recorded request was sent and no other. A request the recording does
 * not have fails it with that request and the one expected, even when the
 * library turned the refusal into an error of its own.
 *
 * @param {Scenario} scenario
 * @returns {Promise<{ result: object, store: import('../../../../src/lib/logging/index.js').MemoryLogStore, workspaceId: string }>}
 *   what the scenario returned, the logs it wrote, and the run's workspace
 */
export async function replayScenario (scenario) {
  const cloud = await replayedCloud(scenario.name)
  const { logger, store } = memoryLogger()

  let result
  try {
    result = await settled(runScenario(scenario, { fetch: cloud.fetch, logger, workspaceId: cloud.workspaceId, files: scenarioFiles() }))
  } catch (error) {
    cloud.expectEverythingReplayed()
    throw error
  }
  cloud.expectEverythingReplayed()
  return { result, store, workspaceId: cloud.workspaceId }
}
