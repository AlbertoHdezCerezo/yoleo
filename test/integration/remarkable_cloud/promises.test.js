import { jest } from '@jest/globals'
import { isRecorded, readRecording } from '../../support/remarkable_cloud/replayed_cloud.js'
import { FAKE, idsCreatedIn, leaksIn } from '../../support/remarkable_cloud/sanitise_recording.js'
import { SCENARIOS } from '../../support/remarkable_cloud/scenarios/index.js'
import { replayScenario } from '../../support/remarkable_cloud/scenarios/replay.js'

// What holds for every recording of the real cloud, and every replay of one.

/** The hosts PROTOCOL.md names (SE-6). */
const CLOUD_HOSTS = ['app.remarkable.com', 'auth.remarkable.com', 'storage.googleapis.com', 'web.eu.tectonic.remarkable.com']

/** What the sanitiser put in place of the account and its secrets: none may reach a log, an error or `toJSON()`. */
const STAND_INS = [FAKE.email, FAKE.accountId, 'UPLOAD-TOKEN', 'EVENTS-ID', 'REDACTED', 'TOKEN']

/** The variables that name an item in a GraphQL request. */
const ITEM_KEYS = ['id', 'ids', 'parentId', 'parent', 'newParentId']

const RECORDED = SCENARIOS.filter(({ name }) => isRecorded(name))

// Every value under an item key, anywhere in the variables.
const itemsNamedIn = (value) => {
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, inner]) => ITEM_KEYS.includes(key) ? [inner].flat() : itemsNamedIn(inner))
}

// The `toJSON()` of every value in the result that has one.
const toJsonIn = (value) => {
  if (value === null || typeof value !== 'object') return []
  const own = typeof value.toJSON === 'function' ? [JSON.stringify(value.toJSON())] : []
  return [...own, ...Object.values(value).flatMap(toJsonIn)]
}

describe('the promises of every recording', () => {
  if (RECORDED.length === 0) {
    test.todo('record the scenarios (npm run record:cloud)')
    return
  }

  describe.each(RECORDED)('$name', ({ name }) => {
    test('SE-5: nothing in the recording looks like a secret or a personal value', async () => {
      expect(leaksIn(await readRecording(name))).toEqual([])
    })

    test('SE-6: every request went to a host PROTOCOL.md names', async () => {
      const { exchanges } = await readRecording(name)

      exchanges.forEach(({ request }) => expect(CLOUD_HOSTS).toContain(new URL(request.url).host))
    })

    test('SH-6: every item a request names is one the same recording created, or the trash', async () => {
      const recording = await readRecording(name)
      const created = idsCreatedIn(recording)
      const named = recording.exchanges.flatMap(({ request }) => [request.json].flat().flatMap((operation) => itemsNamedIn(operation?.variables)))

      named.forEach((id) => expect([...created, 'trash']).toContain(id))
    })
  })
})

describe('the promises of every replay', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
  afterEach(() => jest.useRealTimers())

  if (RECORDED.length === 0) {
    test.todo('record the scenarios (npm run record:cloud)')
    return
  }

  describe.each(RECORDED)('$name', (scenario) => {
    test('SE-5: no log line or toJSON() holds the account or a placeholder secret', async () => {
      const { result, store } = await replayScenario(scenario)
      const texts = [...store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`), ...toJsonIn(result)]

      texts.forEach((text) => STAND_INS.forEach((standIn) => expect(text).not.toContain(standIn)))
    })
  })
})
