import { jest } from '@jest/globals'
import { levelsLogged } from '../../support/logging.js'
import { isRecorded, recordingNames } from '../../support/remarkable_cloud/replayed_cloud.js'
import { FAKE } from '../../support/remarkable_cloud/sanitise_recording.js'
import { SCENARIOS } from '../../support/remarkable_cloud/scenarios/index.js'
import { replayScenario } from '../../support/remarkable_cloud/scenarios/replay.js'

// Every scenario, replayed from its recording of the real cloud, with no
// network (MA-3). A scenario not recorded yet is listed as to do.

const scenarioNamed = (name) => SCENARIOS.find((scenario) => scenario.name === name)

/** What each replay must show, by scenario. */
const EXPECTATIONS = {
  connect: ({ result }) => {
    expect(result.account.id).toBe(FAKE.accountId)
    expect(result.account.email).toBe(FAKE.email)
  },

  connectivity: ({ store }) => {
    expect(levelsLogged(store)).not.toContain('warn')
    expect(levelsLogged(store)).not.toContain('error')
  },

  'list-folders': ({ result, workspaceId }) => {
    expect(result.folders.map(({ id }) => id)).toContain(workspaceId)
  },

  'create-folder': ({ result, workspaceId }) => {
    expect(result.folder).toMatchObject({ name: 'Recorded folder', parentId: workspaceId })
    expect(result.listed).toMatchObject({ id: result.folder.id, name: 'Recorded folder', parentId: workspaceId })
  },

  'upload-pdf': ({ result, workspaceId }) => {
    expect(result.found).toMatchObject({ id: result.document.id, name: 'Recorded PDF', folderId: workspaceId, inTrash: false })
  },

  'upload-epub': ({ result, workspaceId }) => {
    expect(result.found).toMatchObject({ id: result.document.id, name: 'Recorded EPUB', folderId: workspaceId, inTrash: false })
  },

  rename: ({ result }) => {
    expect(result.renamed.name).toBe('Recorded PDF, renamed')
    expect(result.readBack).toMatchObject({ id: result.renamed.id, name: 'Recorded PDF, renamed' })
  },

  move: ({ result, workspaceId }) => {
    expect(result.target.parentId).toBe(workspaceId)
    expect(result.moved.folderId).toBe(result.target.id)
    expect(result.readBack).toMatchObject({ id: result.moved.id, folderId: result.target.id })
  },

  trash: ({ result }) => {
    expect(result.trashed).toMatchObject({ inTrash: true, folderId: null })
    expect(result.readBack).toMatchObject({ id: result.trashed.id, inTrash: true, folderId: null })
  },

  delete: ({ result }) => {
    expect(result.readBack).toBeNull()
  },

  'find-documents': ({ result }) => {
    const [renamed, deleted] = result.found
    expect(renamed).toMatchObject({ id: result.renamed.id, name: 'Recorded PDF, renamed' })
    expect(deleted).toBeNull()
  },

  events: ({ result }) => {
    expect(result.change.changedIds).toContain(result.folder.id)
    expect(result.change.complete).toBe(true)
  }
}

describe('recorded scenarios', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
  afterEach(() => jest.useRealTimers())

  test('every scenario has its expectations', () => {
    expect(Object.keys(EXPECTATIONS).sort()).toEqual(SCENARIOS.map(({ name }) => name).sort())
  })

  test('every recording has a scenario: record again (npm run record:cloud) after removing one', () => {
    const names = SCENARIOS.map(({ name }) => name)

    recordingNames().forEach((recorded) => expect(names).toContain(recorded))
  })

  Object.entries(EXPECTATIONS).forEach(([name, expectations]) => {
    if (!isRecorded(name)) {
      test.todo(`${name}: record it (npm run record:cloud)`)
      return
    }

    test(`${name}: replays as recorded`, async () => {
      expectations(await replayScenario(scenarioNamed(name)))
    })
  })
})
