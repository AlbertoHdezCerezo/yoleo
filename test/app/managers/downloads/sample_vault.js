import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockFixtures } from '../../../../src/app/context/mock/mock_fixtures.js'
import { MockVault } from '../../../../src/app/context/mock/mock_vault.js'
import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'
import { DownloadsRemoved } from '../../../../src/app/events/downloads/downloads_removed.js'
import { BaseModel } from '../../../../src/lib/models/index.js'

// The sample's downloads by their state: one in each, newest first.
const STATES = ['reading', 'sending', 'queued', 'paused', 'cancelled', 'interrupted', 'failed', 'onYourRemarkable']

/** An id no download has. */
export const UNKNOWN = 'download-fixture-unknown'

/**
 * Opens a vault seeded with the sample, and a page's context that keeps what it is given to publish. The sample's
 * notices publish NoticeCreated as the vault saves them: through a publisher of their own, set until
 * `closeSampleVault`.
 *
 * @param {object} [options]
 * @param {(fixtures: MockFixtures) => void} [options.seed] changes the sample before it is saved
 * @returns {Promise<{ context: MockApplicationContext, ids: Record<string, string>, changed: DownloadChanged[], removed: string[][] }>}
 */
export async function openSampleVault ({ seed = () => {} } = {}) {
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
  const fixtures = MockFixtures.sample()
  seed(fixtures)
  await MockVault.open({ fixtures, indexedDB: new IDBFactory() })
  const context = new MockApplicationContext({ sender: 'popup', replyDelayMs: 0 })
  const changed = []
  const removed = []
  DownloadChanged.subscribe(context, event => changed.push(event))
  DownloadsRemoved.subscribe(context, event => removed.push(event.ids))
  const ids = Object.fromEntries(STATES.map((state, index) => [state, fixtures.downloads[index].download.id]))
  return { context, ids, changed, removed }
}

export function closeSampleVault () {
  BaseModel.useDatabase(null)
  BaseModel.usePublisher(null)
}
