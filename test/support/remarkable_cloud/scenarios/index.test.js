import { jest } from '@jest/globals'
import { settled } from '../../fake_timers.js'
import { RecordingFetch } from '../../../../tools/recorder/recording_fetch.js'
import { WriteGuard } from '../../../../tools/recorder/safeguards.js'
import { ReplayedCloud } from '../replayed_cloud.js'
import { leaksIn, sanitiseRecording } from '../sanitise_recording.js'
import { FAKE_USER, GRAPHQL_URL, answeringWithResponses, memoryLogger, webCloudStub } from '../web_cloud_stub.js'
import { scenarioFiles } from './files.js'
import { SCENARIOS, runScenario } from './index.js'

// The recorder's whole path on webCloudStub, with no real cloud: every
// scenario recorded through the WriteGuard, sanitised, then replayed.

const TEST_FOLDER = { id: '11111111-0000-4000-8000-000000000001', type: 'folder', name: 'YoLeo-test', parentId: null }
const WORKSPACE = { id: '11111111-0000-4000-8000-000000000002', type: 'folder', name: 'Recording', parentId: TEST_FOLDER.id }
const PRIVATE = { id: '22222222-0000-4000-8000-000000000001', type: 'folder', name: 'My private folder', parentId: null }
const PRIVATE_DOCUMENT = { id: '22222222-0000-4000-8000-000000000002', type: 'document', name: 'My private diary', parentId: PRIVATE.id }
const LIBRARY = [TEST_FOLDER, WORKSPACE, PRIVATE, PRIVATE_DOCUMENT]

/** How long the stub takes to announce a new folder on the open streams, as the cloud takes about a second. */
const EVENT_DELAY_MS = 1200

// The stub, announcing each folder created on every open stream, as the cloud does.
function announcingNewFolders (cloud) {
  const fetch = async (url, init) => {
    const answered = await cloud.fetch(url, init)
    if (url !== GRAPHQL_URL || !init.body.includes('"CreateFolder"')) return answered

    const [{ data }] = JSON.parse(await answered.text())
    cloud.generation += 1
    const change = JSON.stringify({ latestGeneration: cloud.generation, entriesChanged: [data.createFolder.id] })
    setTimeout(() => cloud.streams.filter(({ open }) => open).forEach((stream) => stream.write(`event: libUpdateV2\ndata: ${change}\n\n`)), EVENT_DELAY_MS)
    return { ...answered, text: async () => JSON.stringify([{ data }]) }
  }
  return { ...cloud, fetch }
}

// A scenario recorded on the stub as the recorder records it, then sanitised.
async function recordedOnTheStub (scenario) {
  const cloud = answeringWithResponses(announcingNewFolders(webCloudStub({ library: LIBRARY })))
  const recordingFetch = new RecordingFetch(cloud.fetch)
  const guard = new WriteGuard({ fetch: recordingFetch.fetch, workspaceId: WORKSPACE.id })
  const { logger } = memoryLogger()

  const result = await settled(runScenario(scenario, { fetch: guard.fetch, logger, workspaceId: WORKSPACE.id, files: scenarioFiles() }))
  const { recording, leaks } = sanitiseRecording({ scenario: scenario.name, recordedAt: '2026-12-05', workspaceId: WORKSPACE.id, exchanges: recordingFetch.exchanges })
  return { result, guard, recordingFetch, recording, leaks }
}

describe('runScenario', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
  afterEach(() => jest.useRealTimers())

  describe.each(SCENARIOS)('$name', (scenario) => {
    test('is recorded on the stub with every safeguard passing, and nothing left to sanitise', async () => {
      const { guard, recordingFetch, leaks } = await recordedOnTheStub(scenario)

      expect(guard.refusals).toBe(0)
      expect(recordingFetch.failedRequests).toBe(0)
      expect(leaks).toEqual([])
    })

    test('keeps the stub\'s account and its other items out of the recording', async () => {
      const { recording } = await recordedOnTheStub(scenario)
      const text = JSON.stringify(recording)

      expect(leaksIn(recording)).toEqual([])
      ;[FAKE_USER.email, FAKE_USER.sub, PRIVATE.id, PRIVATE.name, PRIVATE_DOCUMENT.id, TEST_FOLDER.id].forEach((value) => expect(text).not.toContain(value))
    })

    test('replays its recording, sending every recorded request and no other', async () => {
      const { recording } = await recordedOnTheStub(scenario)
      const cloud = new ReplayedCloud(recording)
      const { logger } = memoryLogger()

      await settled(runScenario(scenario, { fetch: cloud.fetch, logger, workspaceId: WORKSPACE.id, files: scenarioFiles() }))

      expect(() => cloud.expectEverythingReplayed()).not.toThrow()
    })
  })

  test('fails when the workspace is not among the library\'s folders', async () => {
    const cloud = webCloudStub({ library: [TEST_FOLDER] })
    const { logger } = memoryLogger()

    await expect(settled(runScenario(SCENARIOS[0], { fetch: cloud.fetch, logger, workspaceId: WORKSPACE.id, files: scenarioFiles() }))).rejects.toThrow()
  })
})
