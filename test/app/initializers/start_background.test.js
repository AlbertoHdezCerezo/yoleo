import { IDBFactory } from 'fake-indexeddb'

import { MockApplicationContext } from '../../../src/app/context/mock/mock_application_context.js'
import { JobQueued } from '../../../src/app/events/jobs/job_queued.js'
import { StartManager } from '../../../src/app/managers/downloads/start_manager.js'
import { Account } from '../../../src/app/models/account.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { Download } from '../../../src/app/models/download.js'
import { Job } from '../../../src/app/models/job.js'
import { DATABASE_STORES, DATABASE_VERSION } from '../../../src/app/models/database_schema.js'
import { startBackground } from '../../../src/app/initializers/start_background.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { MessageClient } from '../../../src/lib/messaging/index.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'
import { FakePermissions } from '../../support/browser/fake_permissions.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { savedAttempt } from '../../support/models/attempts.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'
import { FILE_LINK, FakeSite } from '../../support/transfer/fake_site.js'

/** The reMarkable account YoLeo is connected to, when another one is signed in to the browser. */
const OTHER_CLOUD_ACCOUNT_ID = 'auth0|other-reader-fixture'

/**
 * @param {string} accountId the cloud account it goes to
 * @returns {Promise<Job>} a download of the fake site's file to the account, pending in the fetch lane, unsaved; its
 *   download and attempt saved, for the stages to record on
 */
async function aDownloadJob (accountId) {
  const download = new Download({ link: FILE_LINK, name: 'Dune', requestedAt: '2026-12-08T10:00:00.000Z' })
  await download.save()
  const attempt = await savedAttempt({ downloadId: download.id, documentName: 'Dune' })
  return new Job({
    type: 'download',
    lane: 'fetch',
    input: { attemptId: attempt.id, link: FILE_LINK, sizeLimit: null, acceptedFormats: null, accountId, folderPath: '/YoLeo', name: 'Dune' },
    queuedAt: '2026-12-08T10:00:00.000Z'
  })
}

/** A site serving a PDF, which the background may fetch from. */
const aPdfSite = () => new FakeSite({ headers: { 'content-type': 'application/pdf' }, chunks: ['%PDF-1.7'] })
/** @returns {FakePermissions} with the fake site's access granted */
const siteGranted = () => new FakePermissions({ granted: [new URL('/*', FILE_LINK).href] })

/** @returns {Promise<void>} once the tasks already queued (IndexedDB's among them) have run */
const queuedTasksRun = () => new Promise(resolve => setImmediate(resolve))

/** @returns {Promise<void>} once the event loop has turned `turns` times: long enough for a pull to start a job */
const someTurns = (turns = 20) => turns === 0 ? Promise.resolve() : queuedTasksRun().then(() => someTurns(turns - 1))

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
 * A background started with the given IndexedDB, connecting to `cloud`,
 * fetching from `site` with the sites `permissions` grants, and a popup that
 * hears what it broadcasts. `connects` counts every connection to the cloud.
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
  const started = startBackground({ browser: { runtime: background, permissions }, indexedDB, connect, fetch: site.fetch })
  return { background, popup, started, connects }
}

/**
 * The vault the background will open, on `indexedDB`, with YoLeo connected to
 * `cloudAccountId` and a download job pending for each account of
 * `queuedFor`: what the background finds when it starts.
 */
async function aVault (indexedDB, { cloudAccountId, queuedFor = [] }) {
  BaseModel.useDatabase(await Database.open({ version: DATABASE_VERSION, stores: DATABASE_STORES, indexedDB }))
  // Downloads and attempts publish their events as they are saved; the background then publishes its own way.
  BaseModel.usePublisher(new MockApplicationContext({ sender: 'popup' }))
  if (cloudAccountId) await Account.connect({ cloudAccountId })
  await queuedFor.reduce(async (previous, accountId) => { await previous; await (await aDownloadJob(accountId)).save() }, Promise.resolve())
}

describe('startBackground', () => {
  afterEach(() => {
    BaseModel.useDatabase(null)
    BaseModel.usePublisher(null)
  })

  test('makes the router listen, and the worker hear JobQueued, before it returns, with nothing awaited', () => {
    const { background, started } = aBackground()

    expect(started).toBeUndefined()
    expect(background.listeners.size).toBe(2)
  })

  test('broadcasts the models\' events to the open pages, from the background', async () => {
    const { popup } = aBackground()
    const messages = []
    popup.onMessage.addListener(message => { messages.push(message) })

    const download = new Download({ link: FILE_LINK, name: 'Dune', requestedAt: '2026-12-08T10:00:00.000Z' })
    await download.save()

    expect(messages).toEqual([expect.objectContaining({ name: 'downloads.created', sender: 'background', payload: expect.objectContaining({ id: download.id }) })])
  })

  test('starts the download jobs left pending, at start-up: the worker takes each through fetching, checking and sending', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { cloudAccountId: cloud.accountId, queuedFor: [cloud.accountId] })

    aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)

    expect(await Job.findByStatus('succeeded')).toEqual([expect.objectContaining({ lane: 'send', step: 'succeeded' })])
    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
  })

  test('starts a job a page queues once the page publishes JobQueued, as the vault tells nobody', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { cloudAccountId: cloud.accountId })
    const { popup } = aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    const client = new MessageClient({ runtime: popup, sender: 'popup', logger: new Logger({ store: new MemoryLogStore() }) })
    await someTurns()

    await (await aDownloadJob(cloud.accountId)).save()
    await someTurns()
    expect(await Job.findByStatus('pending')).toHaveLength(1)

    await client.publish(new JobQueued({}, { sender: 'popup' }))
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 1)
    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
  })

  test('sends a download a page starts, records each step on its attempt, and tells the pages (UC8, DL-13, DA-2)', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { cloudAccountId: cloud.accountId })
    const { popup } = aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    const client = new MessageClient({ runtime: popup, sender: 'popup', logger: new Logger({ store: new MemoryLogStore() }) })
    const heard = []
    Attempt.Events.AttemptUpdated.subscribe(client, ({ attempt }) => heard.push(attempt.state))

    const job = await StartManager.call(client, { link: FILE_LINK, name: 'Dune' })
    const { id } = await Attempt.forJob(job)
    await eventually(async () => (await Attempt.find(id)).state === 'onYourRemarkable')

    const attempt = await Attempt.find(id)
    expect(cloud.documents).toEqual([expect.objectContaining({ name: 'Dune' })])
    expect(attempt).toMatchObject({ jobId: expect.any(String), format: 'pdf', sizeBytes: 8, documentId: cloud.documents[0].id })
    expect(attempt.steps.map(({ stage, endedAt }) => [stage, endedAt !== null])).toEqual([['fetch', true], ['parse', true], ['send', true]])
    await eventually(async () => (await attempt.logs()).some(({ context }) => context.stage === 'send'))
    const logs = await attempt.logs()
    expect(logs).toContainEqual(expect.objectContaining({ level: 'info', context: expect.objectContaining({ stage: 'send' }) }))
    logs.forEach(({ content }) => {
      expect(content).not.toContain(FILE_LINK)
      expect(content).not.toContain('Dune')
    })
    await eventually(() => heard.at(-1) === 'onYourRemarkable')
    expect(heard).toEqual(expect.arrayContaining(['reading', 'sending', 'onYourRemarkable']))
  })

  test('sends every download through the one cloud connection, connected once', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { cloudAccountId: cloud.accountId, queuedFor: [cloud.accountId, cloud.accountId] })

    const { connects } = aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('succeeded')).length === 2)

    expect(cloud.documents).toHaveLength(2)
    expect(connects).toHaveLength(1)
  })

  test('never sends a download to another reMarkable account signed in to the browser: the send fails for OTHER_ACCOUNT', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    // Queued for the browser's account: only YoLeo's account says it is not the one to send to.
    await aVault(indexedDB, { cloudAccountId: OTHER_CLOUD_ACCOUNT_ID, queuedFor: [cloud.accountId] })

    aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([
      expect.objectContaining({ lane: 'send', failure: expect.objectContaining({ stage: 'send', reason: 'OTHER_ACCOUNT' }) })
    ])
    expect(cloud.documents).toEqual([])
  })

  test('records on YoLeo\'s account that its access was lost, when another reMarkable account is signed in to the browser', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { cloudAccountId: OTHER_CLOUD_ACCOUNT_ID, queuedFor: [cloud.accountId] })

    aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Account.current()).toMatchObject({ status: 'accessLost', accessLostReason: 'another-account' })
  })

  test('never sends a download queued for an account YoLeo is no longer connected to: the send fails for NO_ACCOUNT', async () => {
    const indexedDB = new IDBFactory()
    const cloud = new FakeCloud({ folders: ['/YoLeo'] })
    await aVault(indexedDB, { queuedFor: [cloud.accountId] })

    aBackground(indexedDB, { cloud, site: aPdfSite(), permissions: siteGranted() })
    await eventually(async () => (await Job.findByStatus('failed')).length === 1)

    expect(await Job.findByStatus('failed')).toEqual([
      expect.objectContaining({ lane: 'send', failure: expect.objectContaining({ stage: 'send', reason: 'NO_ACCOUNT' }) })
    ])
    expect(cloud.documents).toEqual([])
  })
})
