import { IDBFactory } from 'fake-indexeddb'

import { Account } from '../../../src/app/models/account.js'
import { Job } from '../../../src/app/models/job.js'
import { DATABASE_STORES, DATABASE_VERSION } from '../../../src/app/models/database_schema.js'
import { startBackground } from '../../../src/app/initializers/start_background.js'
import { BaseEvent, EventFailed, INTERNAL_REASON } from '../../../src/lib/events/index.js'
import { BaseManager } from '../../../src/lib/managers/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'
import { FakePermissions } from '../../support/browser/fake_permissions.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'
import { FILE_LINK, FakeSite } from '../../support/transfer/fake_site.js'

/** The reMarkable account YoLeo is connected to, when another one is signed in to the browser. */
const OTHER_CLOUD_ACCOUNT_ID = 'auth0|other-reader-fixture'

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

class SendFile extends BaseEvent {
  static {
    this.named('test.background.sendFile')
  }
}

class FileSent extends BaseEvent {
  static {
    this.named('test.background.fileSent')
  }
}

class QueueDownload extends BaseEvent {
  static {
    this.named('test.background.queueDownload')
    this.field('accountId', String, { required: true })
  }
}

class DownloadQueued extends BaseEvent {
  static {
    this.named('test.background.downloadQueued')
  }
}

// Kept in one of the stores the background opens.
class Note extends BaseModel {
  static {
    this.storedIn('jobs')
    this.attribute('text', String)
  }
}

// Publishes an event when created; kept in another of the stores the background opens.
class Memo extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('text', String)
    this.publishes('MemoCreated', { after: 'create' })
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

// Reads the background's services: the account from the cloud connection, then a file sent through the transfer host.
class SendFileManager extends BaseManager {
  static {
    this.triggeredBy(SendFile)
    this.repliesWith(FileSent)
  }

  async run () {
    const { cloud, transfers } = this.services
    const remarkableCloudAccount = await cloud.connectedRemarkableCloudAccount()
    await transfers.download('job-1', FILE_LINK)
    await transfers.upload('job-1', { accountId: remarkableCloudAccount.id, format: 'pdf', folderPath: '/YoLeo', name: 'Dune' })
    return this.reply(FileSent)
  }
}

// Queues a download as Downloads.Start will: a job pending in the fetch lane, then a pull of the background's worker.
class QueueDownloadManager extends BaseManager {
  static {
    this.triggeredBy(QueueDownload)
    this.repliesWith(DownloadQueued)
  }

  async run ({ accountId }) {
    await aDownloadJob(accountId).save()
    await this.services.worker.pull()
    return this.reply(DownloadQueued)
  }
}

const MANAGERS = { Test: { Ping: PingManager, AddNote: AddNoteManager, SendFile: SendFileManager, QueueDownload: QueueDownloadManager } }

/** @returns {Job} a download of the fake site's file to the account, pending in the fetch lane */
const aDownloadJob = accountId => new Job({
  type: 'download',
  lane: 'fetch',
  input: { link: FILE_LINK, sizeLimit: null, acceptedFormats: null, accountId, folderPath: '/YoLeo', name: 'Dune' },
  queuedAt: '2026-12-08T10:00:00.000Z'
})

/** A site serving a PDF, which the background may fetch from. */
const aPdfSite = () => new FakeSite({ headers: { 'content-type': 'application/pdf' }, chunks: ['%PDF-1.7'] })
/** @returns {FakePermissions} with the fake site's access granted */
const siteGranted = () => new FakePermissions({ granted: [new URL('/*', FILE_LINK).href] })

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

// The worker answers asynchronously: how many turns of the event loop a condition may take to hold.
const MOST_TURNS = 500

/** Resolves once `condition()` holds, letting the event loop turn in between; fails after MOST_TURNS. */
async function eventually (condition, turns = MOST_TURNS) {
  if (await condition()) return
  if (turns === 0) throw new Error('the condition never held')

  await queuedTasksRun()
  return eventually(condition, turns - 1)
}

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

/**
 * A background started with the given IndexedDB, connecting to `cloud`,
 * fetching from `site` with the sites `permissions` grants, and a popup to
 * trigger its managers from. `connects` counts every connection to the cloud.
 */
function aBackground (indexedDB = new IDBFactory(), { cloud = new FakeCloud(), site = new FakeSite(), permissions = new FakePermissions() } = {}) {
  const browser = new FakeBrowser()
  const background = browser.background()
  const popup = browser.page('action/index.html')
  const connects = []
  const connect = (options) => {
    connects.push(options)
    return FakeApi.connect({ ...options, cloud })
  }
  const started = startBackground({ browser: { runtime: background, permissions }, managers: MANAGERS, indexedDB, connect, fetch: site.fetch })
  return { background, popup, started, connects }
}

describe('startBackground', () => {
  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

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

  test('broadcasts the models\' events to the open pages, from the background', async () => {
    const { popup } = aBackground()
    const messages = []
    popup.onMessage.addListener(message => { messages.push(message) })

    const memo = new Memo({ text: 'hello' })
    await memo.save()

    expect(messages).toEqual([expect.objectContaining({ name: 'downloads.created', sender: 'background', payload: { id: memo.id, text: 'hello' } })])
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

  test('gives the managers the cloud connection and the transfer host, which connects through that same connection', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const site = new FakeSite({ headers: { 'content-type': 'application/pdf' }, chunks: ['%PDF-1.7'] })
    const { popup, connects } = aBackground(new IDBFactory(), { cloud, site })
    await Account.connect({ cloudAccountId: cloud.accountId })
    const sendFile = new SendFile({}, { sender: 'popup' })

    expect(await popup.sendMessage(sendFile.toMessage())).toMatchObject({ name: FileSent.definition.name, replyTo: sendFile.eventId })
    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
    expect(connects).toHaveLength(1)
  })

  test('gives the managers the worker, which takes a download job pending in the fetch lane through fetching, checking and sending once pulled', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    await Account.connect({ cloudAccountId: cloud.accountId })
    const queueDownload = new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' })

    expect(await popup.sendMessage(queueDownload.toMessage())).toMatchObject({ name: DownloadQueued.definition.name })
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)

    expect(await Job.findByStatus('succeeded')).toEqual([expect.objectContaining({ lane: 'send', step: 'succeeded' })])
    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
  })

  test('never sends a download to another reMarkable account signed in to the browser: the send fails for OTHER_ACCOUNT', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    await Account.connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID })
    // Queued for the browser's account: only YoLeo's account says it is not the one to send to.
    const queueDownload = new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' })

    await popup.sendMessage(queueDownload.toMessage())
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([
      expect.objectContaining({ lane: 'send', failure: expect.objectContaining({ stage: 'send', reason: 'OTHER_ACCOUNT' }) })
    ])
    expect(cloud.documents).toEqual([])
  })

  test('records on YoLeo\'s account that its access was lost, when another reMarkable account is signed in to the browser', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    await Account.connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID })
    const queueDownload = new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' })

    await popup.sendMessage(queueDownload.toMessage())
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'another-account' })
  })

  test('checks YoLeo\'s account again before every send: after another reMarkable account signed in, the next send fails for OTHER_ACCOUNT and the lost access is recorded', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    await Account.connect({ cloudAccountId: cloud.accountId })
    await popup.sendMessage(new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' }).toMessage())
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)
    cloud.failNext('Account#checkConnectivity', new FakeApi.AccessLostError('another account', { reason: 'another-account' }))

    await popup.sendMessage(new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' }).toMessage())
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([expect.objectContaining({ failure: expect.objectContaining({ reason: 'OTHER_ACCOUNT' }) })])
    expect(cloud.documents).toHaveLength(1)
    expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'another-account' })
  })

  test('checks YoLeo\'s account again before every send: after YoLeo\'s account was disconnected, the next send fails for NO_ACCOUNT', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    const yoleoAccount = await Account.connect({ cloudAccountId: cloud.accountId })
    await popup.sendMessage(new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' }).toMessage())
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)
    await yoleoAccount.disconnect()

    await popup.sendMessage(new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' }).toMessage())
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([expect.objectContaining({ failure: expect.objectContaining({ reason: 'NO_ACCOUNT' }) })])
    expect(cloud.documents).toHaveLength(1)
  })

  test('never sends a download queued for an account YoLeo is no longer connected to: the send fails for NO_ACCOUNT', async () => {
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    const { popup } = aBackground(new IDBFactory(), { cloud, site: aPdfSite(), permissions: siteGranted() })
    const queueDownload = new QueueDownload({ accountId: cloud.accountId }, { sender: 'popup' })

    await popup.sendMessage(queueDownload.toMessage())
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([
      expect.objectContaining({ lane: 'send', failure: expect.objectContaining({ stage: 'send', reason: 'NO_ACCOUNT' }) })
    ])
    expect(cloud.documents).toEqual([])
  })

  test('starts the download jobs left pending, at start-up', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    BaseModel.useDatabase(await Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB }))
    await Account.connect({ cloudAccountId: cloud.accountId })
    await aDownloadJob(cloud.accountId).save()

    aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)

    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
  })
})
