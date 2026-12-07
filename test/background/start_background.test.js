import { IDBFactory } from 'fake-indexeddb'

import { DATABASE_VERSION } from '../../src/background/database_schema.js'
import { startBackground } from '../../src/background/start_background.js'
import { BaseEvent, EventFailed, INTERNAL_REASON } from '../../src/lib/events/index.js'
import { BaseManager } from '../../src/lib/managers/index.js'
import { BaseModel } from '../../src/lib/model/index.js'
import { Database } from '../../src/lib/storage/index.js'
import { FakeBrowser } from '../support/browser/fake_runtime.js'

class Ping extends BaseEvent {
  static {
    this.named('test.background.ping')
  }
}

class Pong extends BaseEvent {
  static {
    this.named('test.background.pong')
  }
}

class AddNote extends BaseEvent {
  static {
    this.named('test.background.addNote')
  }
}

class NoteAdded extends BaseEvent {
  static {
    this.named('test.background.noteAdded')
    this.field('notes', Number, { required: true })
  }
}

// Kept in one of the stores the background opens.
class Note extends BaseModel {
  static {
    this.storedIn('jobs')
    this.attribute('text', String)
  }
}

class PingManager extends BaseManager {
  static {
    this.triggeredBy(Ping)
    this.repliesWith(Pong)
  }

  async run () {
    return this.reply(Pong)
  }
}

class AddNoteManager extends BaseManager {
  static {
    this.triggeredBy(AddNote)
    this.repliesWith(NoteAdded)
  }

  async run () {
    await new Note({ text: 'hello' }).save()
    return this.reply(NoteAdded, { notes: (await Note.search()).length })
  }
}

const MANAGERS = { Test: { Ping: PingManager, AddNote: AddNoteManager } }

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

/**
 * An IndexedDB whose databases start opening only when `finishOpening` is
 * called, so a spec can act while the background's database is still opening.
 */
function aSlowIndexedDB () {
  const factory = new IDBFactory()
  const held = []
  const indexedDB = {
    open: (name, version) => {
      const request = {}
      held.push(() => {
        const opening = factory.open(name, version)
        Object.defineProperties(request, {
          result: { get: () => opening.result },
          error: { get: () => opening.error },
          transaction: { get: () => opening.transaction }
        })
        ;['upgradeneeded', 'success', 'error', 'blocked'].forEach(type => {
          opening[`on${type}`] = () => request[`on${type}`]?.()
        })
      })
      return request
    }
  }
  return { indexedDB, finishOpening: () => held.forEach(open => open()) }
}

/** A background started with the given IndexedDB, and a popup to trigger its managers from. */
function aBackground (indexedDB = new IDBFactory()) {
  const browser = new FakeBrowser()
  const background = browser.background()
  const popup = browser.page('popup/index.html')
  const started = startBackground({ browser: { runtime: background }, managers: MANAGERS, indexedDB })
  return { background, popup, started }
}

describe('startBackground', () => {
  afterEach(() => BaseModel.useDatabase(null))

  test('makes the router listen before it returns, with nothing awaited', () => {
    const { background, started } = aBackground()

    expect(started).toBeUndefined()
    expect(background.listeners.size).toBe(1)
  })

  test('replies to a trigger sent right after with its manager\'s reply', async () => {
    const { popup } = aBackground()
    const ping = new Ping({}, { sender: 'popup' })

    expect(await popup.sendMessage(ping.toMessage())).toMatchObject({ name: Pong.definition.name, replyTo: ping.eventId })
  })

  test('replies to a trigger whose manager uses a model, sent while the database is still opening, once it opens', async () => {
    const { indexedDB, finishOpening } = aSlowIndexedDB()
    const { popup } = aBackground(indexedDB)
    const addNote = new AddNote({}, { sender: 'popup' })
    let reply = null

    const replying = popup.sendMessage(addNote.toMessage()).then(message => { reply = message })
    await queuedTasksRun()
    expect(reply).toBeNull()

    finishOpening()
    await replying
    expect(reply).toMatchObject({ name: NoteAdded.definition.name, replyTo: addNote.eventId, payload: { notes: 1 } })
  })

  test('replies EventFailed to a trigger whose manager uses a model, when the database cannot open', async () => {
    const indexedDB = new IDBFactory()
    // A newer version on disk: opening the background's version fails
    await Database.open({ version: DATABASE_VERSION + 1, stores: [], indexedDB })
    const { popup } = aBackground(indexedDB)
    const addNote = new AddNote({}, { sender: 'popup' })

    expect(await popup.sendMessage(addNote.toMessage())).toMatchObject({
      name: EventFailed.definition.name,
      replyTo: addNote.eventId,
      payload: { reason: INTERNAL_REASON }
    })
  })
})
