import { IDBFactory } from 'fake-indexeddb'

import { DownloadsAnswers } from '../../../../src/app/context/mock/downloads_answers.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../../../src/app/context/mock/mock_vault.js'
import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'
import { DownloadsRemoved } from '../../../../src/app/events/downloads/downloads_removed.js'
import { DownloadsUpdated, NOT_FOUND_REASON, WRONG_STATE_REASON } from '../../../../src/app/events/downloads/downloads_updated.js'
import * as Managers from '../../../../src/app/managers/index.js'
import { UNFINISHED_REASON } from '../../../../src/app/managers/downloads/remove_manager.js'
import { NO_ACCOUNT_REASON, NOT_RETRYABLE_REASON } from '../../../../src/app/managers/downloads/restart_manager.js'
import { Download } from '../../../../src/app/models/download.js'
import { BaseModel } from '../../../../src/lib/model/index.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const UNKNOWN = 'download-fixture-unknown'

// The sample's downloads by their state: one in each, newest first.
const STATES = ['reading', 'sending', 'queued', 'paused', 'cancelled', 'interrupted', 'failed', 'onYourRemarkable']

// A context answering from a vault seeded with the sample, and what it broadcasts.
async function aContext ({ seed = () => {} } = {}) {
  const fixtures = MockFixtures.sample()
  seed(fixtures)
  await MockVault.open({ fixtures, indexedDB: new IDBFactory() })
  const context = new MockApplicationContext({ sender: 'popup', replyDelayMs: 0 })
  new DownloadsAnswers({ context, now: () => NOW }).register()
  const changed = []
  const removed = []
  DownloadChanged.subscribe(context, event => changed.push(event))
  DownloadsRemoved.subscribe(context, event => removed.push(event.ids))
  const ids = Object.fromEntries(STATES.map((state, index) => [state, fixtures.downloads[index].download.id]))
  return { context, ids, changed, removed }
}

// The broadcasts go out once the reply is delivered, one timer of 0 after another: more ticks than any answer sends.
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const broadcastsSent = () => Array.from({ length: 10 }).reduce(previous => previous.then(tick), Promise.resolve())

const latestOf = async id => (await Download.find(id)).latestAttempt()

describe('DownloadsAnswers', () => {
  afterEach(() => BaseModel.useDatabase(null))

  describe('#register', () => {
    test('answers PauseDownloads: the attempt and its download pause, the open step closes, and it is published', async () => {
      const { context, ids, changed } = await aContext()

      const reply = await Managers.Downloads.Pause.trigger(context, { ids: [ids.reading] })
      await broadcastsSent()
      const attempt = await latestOf(ids.reading)

      expect(reply).toBeInstanceOf(DownloadsUpdated)
      expect(reply.succeeded).toEqual([ids.reading])
      expect((await Download.find(ids.reading)).state).toBe('paused')
      expect(attempt.steps.at(-1)).toMatchObject({ state: 'paused', endedAt: NOW.toISOString() })
      expect(changed.map(({ download, attempt }) => [download.id, download.state, attempt.state])).toEqual([[ids.reading, 'paused', 'paused']])
    })

    test('answers ResumeDownloads: a paused attempt reads again from its stage, in a step of its own', async () => {
      const { context, ids, changed } = await aContext()

      const reply = await Managers.Downloads.Resume.trigger(context, { ids: [ids.paused, ids.interrupted] })
      await broadcastsSent()
      const attempt = await latestOf(ids.paused)

      expect(reply.succeeded).toEqual([ids.paused, ids.interrupted])
      expect(attempt.state).toBe('reading')
      expect(attempt.steps.map(({ stage, state, endedAt }) => [stage, state, endedAt === null])).toEqual([['fetch', 'paused', false], ['fetch', 'reading', true]])
      expect(changed.map(({ download }) => [download.id, download.state])).toEqual([[ids.paused, 'reading'], [ids.interrupted, 'reading']])
    })

    test('answers CancelDownloads: the attempt is cancelled and finished', async () => {
      const { context, ids } = await aContext()

      await Managers.Downloads.Cancel.trigger(context, { ids: [ids.queued] })
      const attempt = await latestOf(ids.queued)

      expect(attempt.state).toBe('cancelled')
      expect(attempt.finishedAt).toBe(NOW.toISOString())
      expect((await Download.find(ids.queued)).state).toBe('cancelled')
    })

    test('a pause, resume or cancel its state does not allow fails with WRONG_STATE, the download unchanged (SH-5)', async () => {
      const { context, ids, changed } = await aContext()

      const paused = await Managers.Downloads.Pause.trigger(context, { ids: [ids.onYourRemarkable, ids.sending] })
      const resumed = await Managers.Downloads.Resume.trigger(context, { ids: [ids.reading, ids.onYourRemarkable] })
      const cancelled = await Managers.Downloads.Cancel.trigger(context, { ids: [ids.failed, UNKNOWN] })
      await broadcastsSent()

      expect(paused.succeeded).toEqual([ids.sending])
      expect(paused.failed).toEqual([{ id: ids.onYourRemarkable, reason: WRONG_STATE_REASON }])
      expect(resumed.failed.map(({ id, reason }) => [id, reason])).toEqual([[ids.reading, WRONG_STATE_REASON], [ids.onYourRemarkable, WRONG_STATE_REASON]])
      expect(cancelled.failed.map(({ id, reason }) => [id, reason])).toEqual([[ids.failed, WRONG_STATE_REASON], [UNKNOWN, NOT_FOUND_REASON]])
      expect((await Download.find(ids.onYourRemarkable)).state).toBe('onYourRemarkable')
      expect((await Download.find(ids.failed)).state).toBe('failed')
      expect(changed.map(({ download }) => download.id)).toEqual([ids.sending])
    })

    test('answers RestartDownloads: a new attempt for a failed download and for one on the reMarkable, each published', async () => {
      const { context, ids, changed } = await aContext()

      const reply = await Managers.Downloads.Restart.trigger(context, { ids: [ids.failed, ids.onYourRemarkable] })
      await broadcastsSent()

      expect(reply.succeeded).toEqual([ids.failed, ids.onYourRemarkable])
      expect(changed.map(({ download, attempt }) => [download.id, attempt.number, attempt.state])).toEqual([[ids.failed, 2, 'queued'], [ids.onYourRemarkable, 2, 'queued']])
      expect((await Download.find(ids.failed)).state).toBe('queued')
    })

    test('a restart goes on past a failure: one under way is not retryable, an unknown id is not found (SH-5)', async () => {
      const { context, ids } = await aContext()

      const reply = await Managers.Downloads.Restart.trigger(context, { ids: [ids.reading, UNKNOWN, ids.cancelled] })

      expect(reply.succeeded).toEqual([ids.cancelled])
      expect(reply.failed).toEqual([{ id: ids.reading, reason: NOT_RETRYABLE_REASON }, { id: UNKNOWN, reason: NOT_FOUND_REASON }])
    })

    test('a restart with no account connected fails with NO_ACCOUNT, its new attempt failed at once (DL-15)', async () => {
      const { context, ids } = await aContext({ seed: fixtures => { fixtures.account = null } })

      const reply = await Managers.Downloads.Restart.trigger(context, { ids: [ids.failed] })

      expect(reply.failed).toEqual([{ id: ids.failed, reason: NO_ACCOUNT_REASON }])
      expect((await latestOf(ids.failed)).number).toBe(2)
    })

    test('answers RemoveDownloads: the finished ones go, the one under way stays, and one DownloadsRemoved names them', async () => {
      const { context, ids, removed } = await aContext()

      const reply = await Managers.Downloads.Remove.trigger(context, { ids: [ids.failed, ids.reading, ids.cancelled] })
      await broadcastsSent()

      expect(reply.succeeded).toEqual([ids.failed, ids.cancelled])
      expect(reply.failed).toEqual([{ id: ids.reading, reason: UNFINISHED_REASON }])
      expect(removed).toEqual([[ids.failed, ids.cancelled]])
      expect((await Download.search()).map(({ id }) => id)).not.toContain(ids.failed)
    })

    test('removing nothing it knows publishes nothing', async () => {
      const { context, removed } = await aContext()

      const reply = await Managers.Downloads.Remove.trigger(context, { ids: [UNKNOWN] })
      await broadcastsSent()

      expect(reply.failed).toEqual([{ id: UNKNOWN, reason: NOT_FOUND_REASON }])
      expect(removed).toEqual([])
    })

    test('answers ClearHistory: every finished download goes, the ones under way stay', async () => {
      const { context, ids, removed } = await aContext()

      const reply = await Managers.Downloads.Clear.trigger(context, {})
      await broadcastsSent()
      const finished = [ids.cancelled, ids.interrupted, ids.failed, ids.onYourRemarkable]

      expect(reply.succeeded.toSorted()).toEqual(finished.toSorted())
      expect(removed.map(removedIds => removedIds.toSorted())).toEqual([finished.toSorted()])
      expect((await Download.search()).map(({ state }) => state).toSorted()).toEqual(['paused', 'queued', 'reading', 'sending'])
    })
  })
})
