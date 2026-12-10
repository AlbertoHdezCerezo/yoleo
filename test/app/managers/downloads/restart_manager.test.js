import { Download } from '../../../../src/app/models/download.js'
import { RestartManager } from '../../../../src/app/managers/downloads/restart_manager.js'
import { closeSampleVault, openSampleVault, UNKNOWN } from './sample_vault.js'

const latestOf = async id => (await Download.find(id)).latestAttempt()

// The sample's failed download (TOO_LARGE) may be tried again once its configuration allows more; this one may not.
const failureThatWillNotPass = fixtures => {
  const failed = fixtures.downloads[6].attempts.at(-1)
  failed.failure = { ...failed.failure, retryable: false }
}

afterEach(closeSampleVault)

describe('RestartManager', () => {
  describe('.call', () => {
    test('adds a new attempt to a failed download and to one on the reMarkable, and tells the other pages (UC18, UC19)', async () => {
      const { context, ids, changed } = await openSampleVault()

      const restarted = await RestartManager.call([ids.failed, ids.onYourRemarkable], context)

      expect(restarted.map(({ id, state }) => [id, state])).toEqual([[ids.failed, 'queued'], [ids.onYourRemarkable, 'queued']])
      expect(changed.map(({ download, attempt }) => [download.id, attempt.number, attempt.state])).toEqual([[ids.failed, 2, 'queued'], [ids.onYourRemarkable, 2, 'queued']])
    })

    test('skips one gone, under way, or failed for a reason a new attempt can\'t help (SH-2, SH-5)', async () => {
      const { context, ids } = await openSampleVault({ seed: failureThatWillNotPass })

      const restarted = await RestartManager.call([ids.reading, UNKNOWN, ids.failed, ids.cancelled], context)

      expect(restarted.map(({ id }) => id)).toEqual([ids.cancelled])
      expect(await (await Download.find(ids.failed)).attempts()).toHaveLength(1)
    })

    test('with no account connected, returns the download with its new attempt failed at once (DL-15)', async () => {
      const { context, ids } = await openSampleVault({ seed: fixtures => { fixtures.account = null } })

      const [restarted] = await RestartManager.call([ids.cancelled], context)

      expect(restarted.state).toBe('failed')
      expect(await latestOf(ids.cancelled)).toMatchObject({ number: 2, failure: expect.objectContaining({ reason: 'NO_ACCOUNT' }) })
    })
  })
})
