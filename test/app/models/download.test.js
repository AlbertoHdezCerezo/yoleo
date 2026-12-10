import { IDBFactory } from 'fake-indexeddb'

import { Account } from '../../../src/app/models/account.js'
import { Attempt } from '../../../src/app/models/attempt.js'
import { Download } from '../../../src/app/models/download.js'
import { DownloadConfiguration } from '../../../src/app/models/download_configuration.js'
import { DownloadStateError } from '../../../src/app/models/errors.js'
import { BaseModel } from '../../../src/lib/models/index.js'
import { Database } from '../../../src/lib/storage/index.js'

const LINK = 'https://example.com/papers/attention.pdf'
const NAME = 'Attention is all you need'
const READER_FOLDER = '/Reading list'

const at = iso => () => new Date(iso)
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const ids = models => models.map(model => model.id).sort()

/** Asserts the error's message holds neither the reader's link nor their name (SE-5). */
function expectNothingOfTheReaders (error) {
  expect(error.message).not.toContain(LINK)
  expect(error.message).not.toContain(NAME)
}

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

const connectAccount = () => Account.connect({ cloudAccountId: 'auth0|reader-fixture' })

/** @returns {Promise<Download>} a download whose latest attempt is in `state`, with that attempt's `failure` */
async function downloadEndedIn (state, failure = null) {
  const download = await Download.start({ link: LINK, name: NAME })
  const attempt = await download.latestAttempt()
  attempt.state = state
  attempt.failure = failure
  await attempt.save()
  download.state = state
  await download.save()
  return download
}

describe('Download', () => {
  let account

  beforeEach(async () => {
    const stores = ['downloads', 'attempts', 'accounts', 'downloadConfigurations', 'logs']
    const database = await Database.open({ version: 1, stores, indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
    account = await connectAccount()
  })

  describe('constructor', () => {
    const validValues = { link: LINK, name: NAME, requestedAt: '2026-12-08T10:00:00.000Z' }

    test('starts queued, in the configuration’s folder', async () => {
      const download = new Download(validValues)

      expect(download).toMatchObject({ state: 'queued', folderPath: null })
      expect(await download.validate()).toBe(true)
    })

    test('requires the link, the name and when it was asked for', async () => {
      const download = new Download()

      expect(await download.validate()).toBe(false)
      expect(brokenRules(download)).toEqual([
        { field: 'link', rule: 'required' },
        { field: 'name', rule: 'required' },
        { field: 'requestedAt', rule: 'required' }
      ])
    })

    test.each(['example.com/a.pdf', 'ftp://example.com/a.pdf', 'file:///home/reader/a.pdf'])('refuses %s, which is not a web address', async link => {
      const download = new Download({ ...validValues, link })

      expect(await download.validate()).toBe(false)
      expect(brokenRules(download)).toEqual([{ field: 'link', rule: 'linkIsAWebAddress' }])
    })

    test('refuses a name of only spaces', async () => {
      const download = new Download({ ...validValues, name: '   ' })

      expect(await download.validate()).toBe(false)
      expect(brokenRules(download)).toEqual([{ field: 'name', rule: 'nameIsNotBlank' }])
    })

    test.each(['', 'Papers'])('refuses the folder %p, which does not start at the top level', async folderPath => {
      const download = new Download({ ...validValues, folderPath })

      expect(await download.validate()).toBe(false)
      expect(brokenRules(download)).toEqual([{ field: 'folderPath', rule: 'folderPathIsAbsolute' }])
    })

    test('refuses a state that is not an attempt’s', async () => {
      const download = new Download({ ...validValues, state: 'running' })

      expect(await download.validate()).toBe(false)
      expect(brokenRules(download)).toEqual([{ field: 'state', rule: 'in' }])
    })
  })

  describe('.nameFor', () => {
    test.each([
      ['the last part of the path without its extension', 'https://example.com/papers/attention.pdf', 'attention'],
      ['the last part of the path when the query names the document', 'https://example.com/download?id=123', 'download'],
      ['the last part of the path, decoded', 'https://example.com/papers/Attention%20is%20all.pdf', 'Attention is all'],
      ['only the last extension', 'https://example.com/archive.tar.gz', 'archive.tar'],
      ['a name that starts with a dot as it is', 'https://example.com/.notes', '.notes'],
      ['the host when the path is empty', 'https://example.com/', 'example.com']
    ])('gives %s', (_, link, name) => {
      expect(Download.nameFor(link)).toBe(name)
    })
  })

  describe('.start', () => {
    test('saves the download, named after its link, asked for now', async () => {
      const download = await Download.start({ link: LINK, now: at('2026-12-08T10:00:00.000Z') })

      expect(download.draft).toBe(false)
      expect(await Download.find(download.id)).toMatchObject({ link: LINK, name: 'attention', folderPath: null, requestedAt: '2026-12-08T10:00:00.000Z', state: 'queued' })
    })

    test('keeps the name the reader gave', async () => {
      const download = await Download.start({ link: LINK, name: NAME })

      expect((await Download.find(download.id)).name).toBe(NAME)
    })

    test('saves attempt 1, queued, to the configuration’s folder, with the configuration and the account', async () => {
      const download = await Download.start({ link: LINK, name: NAME, now: at('2026-12-08T10:00:00.000Z') })
      const configuration = await DownloadConfiguration.default()

      const attempts = await download.attempts()

      expect(attempts).toHaveLength(1)
      expect(attempts[0]).toMatchObject({
        downloadId: download.id,
        jobId: null,
        number: 1,
        state: 'queued',
        folderPath: '/YoLeo',
        documentName: NAME,
        configuration: configuration.toObject(),
        accountId: account.id,
        failure: null,
        startedAt: '2026-12-08T10:00:00.000Z',
        finishedAt: null
      })
    })

    test('sends attempt 1 to the folder the reader chose', async () => {
      const download = await Download.start({ link: LINK, folderPath: READER_FOLDER })

      expect((await download.latestAttempt()).folderPath).toBe(READER_FOLDER)
    })

    test('sends attempt 1 to the folder of the configuration for the link’s website', async () => {
      await new DownloadConfiguration({ kind: 'site', site: 'example.com', folderPath: '/Papers' }).save()

      const download = await Download.start({ link: LINK })

      expect((await download.latestAttempt()).folderPath).toBe('/Papers')
    })

    test('keeps the download with no account connected, its attempt failed with NO_ACCOUNT and no job (DL-15)', async () => {
      await account.disconnect()

      const download = await Download.start({ link: LINK, now: at('2026-12-08T10:00:00.000Z') })
      const attempt = await download.latestAttempt()

      expect(attempt).toMatchObject({ state: 'failed', jobId: null, accountId: null, finishedAt: '2026-12-08T10:00:00.000Z' })
      expect(attempt.failure).toMatchObject({ reason: 'NO_ACCOUNT', retryable: true })
      expect((await Download.find(download.id)).state).toBe('failed')
    })

    test.each([
      ['a link that is not a web address', { link: 'not a link' }, { field: 'link', rule: 'linkIsAWebAddress' }],
      ['a blank name', { link: LINK, name: '  ' }, { field: 'name', rule: 'nameIsNotBlank' }],
      ['a folder that does not start at the top level', { link: LINK, folderPath: '' }, { field: 'folderPath', rule: 'folderPathIsAbsolute' }]
    ])('saves nothing for %s, and says why', async (_, options, brokenRule) => {
      const download = await Download.start(options)

      expect(download.draft).toBe(true)
      expect(brokenRules(download)).toContainEqual(brokenRule)
      expect(await Download.search()).toEqual([])
      expect(await Attempt.search()).toEqual([])
    })
  })

  describe('#attempts', () => {
    test('gives its attempts by number, and no other download’s', async () => {
      const download = await downloadEndedIn('cancelled')
      await download.retry()
      await Download.start({ link: LINK })

      const attempts = await download.attempts()

      expect(attempts.map(attempt => attempt.number)).toEqual([1, 2])
      attempts.forEach(attempt => expect(attempt).toBeInstanceOf(Attempt))
    })
  })

  describe('#latestAttempt', () => {
    test('gives the attempt with the highest number', async () => {
      const download = await downloadEndedIn('cancelled')
      const retried = await download.retry()

      expect((await download.latestAttempt()).id).toBe(retried.id)
    })
  })

  describe('#retry', () => {
    test.each([
      ['a failure that may pass', 'failed', { reason: 'NETWORK', retryable: true }],
      ['a cancel', 'cancelled', null],
      ['an interruption', 'interrupted', null]
    ])('after %s, saves attempt 2, queued, with the configuration in use now', async (_, state, failure) => {
      const download = await downloadEndedIn(state, failure)
      const configuration = await DownloadConfiguration.default()
      configuration.folderPath = '/Elsewhere'
      await configuration.save()

      const attempt = await download.retry({ now: at('2026-12-08T11:00:00.000Z') })

      expect(await Attempt.find(attempt.id)).toMatchObject({ number: 2, state: 'queued', folderPath: '/Elsewhere', configuration: configuration.toObject(), accountId: account.id, startedAt: '2026-12-08T11:00:00.000Z' })
      expect((await Download.find(download.id)).state).toBe('queued')
    })

    test('keeps the attempt before as it was', async () => {
      const download = await downloadEndedIn('failed', { reason: 'NETWORK', retryable: true })

      await download.retry()

      expect((await download.attempts())[0]).toMatchObject({ state: 'failed', failure: { reason: 'NETWORK', retryable: true } })
    })

    test('succeeds after connecting, when the download was kept with no account (DL-15)', async () => {
      await account.disconnect()
      const download = await Download.start({ link: LINK })
      const reconnected = await connectAccount()

      const attempt = await download.retry()

      expect(attempt).toMatchObject({ state: 'queued', accountId: reconnected.id, failure: null })
    })

    test.each([
      ['succeeded', 'onYourRemarkable', null],
      ['failed for a reason that will not pass', 'failed', { reason: 'TOO_LARGE', retryable: false }],
      ['is unfinished', 'reading', null]
    ])('refuses when its latest attempt %s, and saves nothing', async (_, state, failure) => {
      const download = await downloadEndedIn(state, failure)

      const error = await rejectionOf(download.retry())

      expect(error).toBeInstanceOf(DownloadStateError)
      expectNothingOfTheReaders(error)
      expect(await download.attempts()).toHaveLength(1)
    })
  })

  describe('#downloadAgain', () => {
    test('sends one on the reMarkable again, as attempt 2 with the same name (UC18)', async () => {
      const download = await downloadEndedIn('onYourRemarkable')

      const attempt = await download.downloadAgain({ now: at('2026-12-08T11:00:00.000Z') })

      expect(await Attempt.find(attempt.id)).toMatchObject({ number: 2, state: 'queued', documentName: NAME, startedAt: '2026-12-08T11:00:00.000Z' })
      expect(download.state).toBe('queued')
      expect((await Download.find(download.id)).state).toBe('queued')
    })

    test('tries any other again as retry does', async () => {
      const download = await downloadEndedIn('cancelled')

      expect(await download.downloadAgain()).toMatchObject({ number: 2, state: 'queued' })
    })

    test.each([
      ['failed for a reason that will not pass', 'failed', { reason: 'TOO_LARGE', retryable: false }],
      ['is unfinished', 'reading', null]
    ])('refuses, as retry does, when its latest attempt %s', async (_, state, failure) => {
      const download = await downloadEndedIn(state, failure)

      expect(await rejectionOf(download.downloadAgain())).toBeInstanceOf(DownloadStateError)
      expect(await download.attempts()).toHaveLength(1)
    })
  })

  describe('#pause', () => {
    test('pauses its latest attempt, and takes its state', async () => {
      const download = await Download.start({ link: LINK })

      const attempt = await download.pause()

      expect(attempt.state).toBe('paused')
      expect(download.state).toBe('paused')
      expect((await Download.find(download.id)).state).toBe('paused')
    })

    test('refuses as its attempt does', async () => {
      const download = await downloadEndedIn('sending')

      expect(await rejectionOf(download.pause())).toBeInstanceOf(DownloadStateError)
    })
  })

  describe('#cancel', () => {
    test('cancels its latest attempt, and takes its state', async () => {
      const download = await downloadEndedIn('paused')

      const attempt = await download.cancel()

      expect(attempt.state).toBe('cancelled')
      expect(download.state).toBe('cancelled')
      expect((await Download.find(download.id)).state).toBe('cancelled')
    })

    test('refuses as its attempt does', async () => {
      const download = await downloadEndedIn('onYourRemarkable')

      expect(await rejectionOf(download.cancel())).toBeInstanceOf(DownloadStateError)
    })
  })

  describe('#resume', () => {
    test('queues a paused attempt again', async () => {
      const download = await downloadEndedIn('paused')

      const attempt = await download.resume()

      expect(attempt).toMatchObject({ number: 1, state: 'queued' })
      expect(download.state).toBe('queued')
    })

    test('starts an interrupted one again from the beginning, as a new attempt (UC10)', async () => {
      const download = await downloadEndedIn('interrupted')

      const attempt = await download.resume()

      expect(attempt).toMatchObject({ number: 2, state: 'queued' })
      expect((await download.attempts())[0].state).toBe('interrupted')
      expect((await Download.find(download.id)).state).toBe('queued')
    })

    test.each(['reading', 'failed'])('refuses when its latest attempt is %s', async (state) => {
      const download = await downloadEndedIn(state, state === 'failed' ? { reason: 'NETWORK', retryable: true } : null)

      expect(await rejectionOf(download.resume())).toBeInstanceOf(DownloadStateError)
      expect(await download.attempts()).toHaveLength(1)
    })
  })

  describe('#destroy', () => {
    test('removes the download and every attempt', async () => {
      const download = await downloadEndedIn('cancelled')
      const retried = await download.retry()
      retried.state = 'failed'
      retried.failure = { reason: 'TOO_LARGE', retryable: false }
      await retried.save()
      const other = await Download.start({ link: LINK })

      await download.destroy()

      expect((await Download.search()).map(kept => kept.id)).toEqual([other.id])
      expect((await Attempt.search()).map(kept => kept.downloadId)).toEqual([other.id])
    })

    test('refuses while its latest attempt is unfinished, and removes nothing', async () => {
      const download = await Download.start({ link: LINK, name: NAME })

      const error = await rejectionOf(download.destroy())

      expect(error).toBeInstanceOf(DownloadStateError)
      expectNothingOfTheReaders(error)
      expect(await Download.search()).toHaveLength(1)
      expect(await Attempt.search()).toHaveLength(1)
    })
  })

  describe('.unfinished', () => {
    test('gives the downloads whose latest attempt is queued, reading, sending or paused', async () => {
      const queued = await Download.start({ link: LINK })
      const paused = await downloadEndedIn('paused')
      await downloadEndedIn('cancelled')

      expect(ids(await Download.unfinished())).toEqual([queued.id, paused.id].sort())
    })
  })

  describe('.sentBefore', () => {
    /** @returns {Promise<Attempt>} the latest attempt of a download of `link` that reached the reMarkable at `finishedAt` */
    async function sentAt (finishedAt, { link = LINK, folderPath = READER_FOLDER } = {}) {
      const download = await Download.start({ link, folderPath })
      const attempt = await download.latestAttempt()
      attempt.state = 'onYourRemarkable'
      attempt.finishedAt = finishedAt
      await attempt.save()
      download.state = 'onYourRemarkable'
      await download.save()
      return attempt
    }

    test('gives the attempt of the link that reached the reMarkable last', async () => {
      await sentAt('2026-11-01T10:00:00.000Z', { folderPath: '/Older' })
      const latest = await sentAt('2026-11-12T10:00:00.000Z')
      await sentAt('2026-11-20T10:00:00.000Z', { link: 'https://example.com/other.pdf' })

      const attempt = await Download.sentBefore(LINK)

      expect(attempt.id).toBe(latest.id)
      expect(attempt).toMatchObject({ finishedAt: '2026-11-12T10:00:00.000Z', folderPath: READER_FOLDER })
    })

    test('gives null when no download of the link reached the reMarkable', async () => {
      await downloadEndedIn('failed', { reason: 'NOT_FOUND', retryable: false })
      await Download.start({ link: LINK })

      expect(await Download.sentBefore(LINK)).toBeNull()
    })
  })

  describe('.finished', () => {
    test('gives the downloads whose latest attempt is cancelled, interrupted, failed or on the reMarkable', async () => {
      await Download.start({ link: LINK })
      const cancelled = await downloadEndedIn('cancelled')
      const sent = await downloadEndedIn('onYourRemarkable')

      expect(ids(await Download.finished())).toEqual([cancelled.id, sent.id].sort())
    })
  })
})
