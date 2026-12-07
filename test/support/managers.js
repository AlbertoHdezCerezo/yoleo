import { IDBFactory } from 'fake-indexeddb'

import { Logger, MemoryLogStore } from '../../src/lib/logging/index.js'
import { EventBroadcaster } from '../../src/lib/messaging/index.js'
import { BaseModel } from '../../src/lib/model/index.js'
import { Database } from '../../src/lib/storage/index.js'
import { FakeBrowser } from './browser/fake_runtime.js'

/**
 * Gives the models a fresh, empty vault with the stores named.
 *
 * @param {string[]} stores
 */
export async function useEmptyDatabase (stores) {
  BaseModel.useDatabase(await Database.open({ version: 1, stores, indexedDB: new IDBFactory() }))
}

/**
 * Handles a trigger sent from the popup with a fresh instance of the
 * manager, as the initialiser does, in a background of its own.
 *
 * @param {typeof import('../../src/lib/managers/index.js').BaseManager} Manager
 * @param {import('../../src/lib/events/index.js').BaseEvent} trigger
 * @returns {Promise<{ reply: import('../../src/lib/events/index.js').BaseEvent, logs: string[] }>}
 *   the reply, and every log line written meanwhile with its context, as text
 */
export async function handled (Manager, trigger) {
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  const broadcaster = new EventBroadcaster({ runtime: new FakeBrowser().background(), logger })

  const reply = await new Manager({ broadcaster, logger }).handle(trigger.toMessage(), { sender: trigger.sender })
  const logs = store.list().map(({ content, context }) => `${content} ${JSON.stringify(context)}`)
  return { reply, logs }
}
