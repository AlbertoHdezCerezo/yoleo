import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { DATABASE_STORES } from '../../../src/app/models/database_schema.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

/**
 * Opens a fresh vault with every store, and publishes the models' events
 * through a mock context, as the background does: downloads and attempts
 * publish theirs as they are saved.
 *
 * @returns {Promise<void>}
 */
export async function useVault () {
  BaseModel.useDatabase(await Database.open({ version: 1, stores: DATABASE_STORES, indexedDB: new IDBFactory() }))
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'background' }))
}

/**
 * @param {object} [values] the attempt's, over a queued first attempt's
 * @returns {Promise<Attempt>} an attempt, saved in the vault `useVault` opened
 */
export async function savedAttempt (values = {}) {
  const attempt = new Attempt({
    downloadId: 'download-1',
    number: 1,
    folderPath: '/YoLeo',
    documentName: 'report-fixture',
    configuration: { folderPath: '/YoLeo' },
    startedAt: '2026-12-08T10:00:00.000Z',
    ...values
  })
  await attempt.save()
  return attempt
}
