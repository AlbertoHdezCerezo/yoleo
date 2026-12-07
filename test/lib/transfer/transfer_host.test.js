/** @jest-environment node */
import { jest } from '@jest/globals'
import { Downloader, HeldFile, SiteRefusedError, TransferError, TransferHost, Uploader } from '../../../src/lib/transfer/index.js'
import { TransferCommand } from '../../../src/lib/transfer/transfer_message.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'
import { FakeSite, FILE_LINK } from '../../support/transfer/fake_site.js'

const FOLDER_PATH = '/YoLeo/Papers'
const NAME = 'Attention is all you need'
const PDF = { 'content-type': 'application/pdf', 'content-length': '16' }
const CHUNKS = ['%PDF-1.7', ' fixture']

// A host in an offscreen document of `browser`, fetching from `site` and sending to `cloud`, with the store of its logs.
function aHost ({ site = new FakeSite({ headers: PDF, chunks: CHUNKS }), fetch = site.fetch, cloud = new FakeCloud(), browser = new FakeBrowser() } = {}) {
  const store = new MemoryLogStore()
  const logger = new Logger({ store })
  const connect = jest.fn(() => FakeApi.connect({ logger, cloud }))
  const runtime = browser.offscreenDocument('pages/offscreen.html')
  const host = new TransferHost({
    runtime,
    downloader: new Downloader({ fetch, logger }),
    uploader: new Uploader({ logger }),
    connect,
    logger
  })
  return { host, site, cloud, connect, store, browser, runtime }
}

// Lets a download reach the read it waits on.
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('TransferHost', () => {
  describe('#download', () => {
    test('resolves with the file held, its size and type', async () => {
      const { host } = aHost()

      const file = await host.download('job-1', FILE_LINK)

      expect(file).toEqual(new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' }))
    })

    test('passes the progress, with the job\'s id', async () => {
      const { host } = aHost()
      const onProgress = jest.fn()

      await host.download('job-1', FILE_LINK, { onProgress })

      expect(onProgress.mock.calls.map(([progress]) => ({ ...progress }))).toEqual([
        { jobId: 'job-1', done: 8, total: 16 },
        { jobId: 'job-1', done: 16, total: 16 }
      ])
    })

    test('passes the size limit to the Downloader', async () => {
      const { host } = aHost()

      await expect(host.download('job-1', FILE_LINK, { maxBytes: 10 })).rejects.toMatchObject({ size: 16, limit: 10 })
    })

    test('rejects with a TransferError when the job already holds a file, and keeps it', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)

      await expect(host.download('job-1', FILE_LINK)).rejects.toBeInstanceOf(TransferError)
      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })
      expect(await cloud.documents[0].file.text()).toBe('%PDF-1.7 fixture')
    })

    test('rejects with the Downloader\'s error, and holds nothing', async () => {
      const { host } = aHost({ site: new FakeSite({ status: 404 }) })

      await expect(host.download('job-1', FILE_LINK)).rejects.toMatchObject({ constructor: SiteRefusedError, status: 404 })
      await expect(host.release('job-1')).rejects.toBeInstanceOf(TransferError)
    })

    test('never logs the link', async () => {
      const { host, store } = aHost({ site: new FakeSite({ status: 404 }) })
      await expect(host.download('job-1', FILE_LINK)).rejects.toThrow()

      expect(store.list().length).toBeGreaterThan(0)
      expect(JSON.stringify(store.list())).not.toContain(FILE_LINK)
    })
  })

  describe('#upload', () => {
    test('sends that job\'s file and resolves with the new document\'s id', async () => {
      const sites = [new FakeSite({ chunks: ['%PDF-1.7 first'] }), new FakeSite({ chunks: ['%PDF-2.0 other'] })]
      const { host, cloud } = aHost({ fetch: (url, init) => sites.shift().fetch(url, init) })
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      const documentId = await host.upload('job-2', { folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.documents).toEqual([expect.objectContaining({ id: documentId, name: NAME })])
      expect(await cloud.documents[0].file.text()).toBe('%PDF-2.0 other')
    })

    test('passes the progress, with the job\'s id', async () => {
      const { host } = aHost()
      await host.download('job-1', FILE_LINK)
      const onProgress = jest.fn()

      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME, onProgress })

      expect(onProgress.mock.calls.at(-1)[0]).toMatchObject({ jobId: 'job-1', done: 16, total: 16 })
    })

    test('rejects with a TransferError for a job holding no file', async () => {
      const { host, connect } = aHost()

      await expect(host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(TransferError)
      expect(connect).not.toHaveBeenCalled()
    })

    test('connects once and reuses the account', async () => {
      const { host, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })
      await host.upload('job-2', { folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(1)
    })

    test('connects again after the connection failed', async () => {
      const { host, cloud, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      cloud.goOffline()
      await expect(host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(FakeApi.NetworkError)
      cloud.goOnline()

      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(2)
      expect(cloud.documents).toHaveLength(1)
    })

    test('connects again after the account was lost', async () => {
      const { host, cloud, connect } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })
      cloud.failNext('Folder#upload', new FakeApi.AccessLostError('signed out', { reason: 'signed-out' }))
      await expect(host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(FakeApi.AccessLostError)

      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })

      expect(connect).toHaveBeenCalledTimes(2)
    })

    test('never logs the folder path or the name', async () => {
      const { host, cloud, store } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })
      cloud.failNext('Folder#upload', new FakeApi.NetworkError('the cloud did not answer'))
      await expect(host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })).rejects.toThrow()

      const logged = JSON.stringify(store.list())
      expect(logged).not.toContain('YoLeo/Papers')
      expect(logged).not.toContain(NAME)
    })
  })

  describe('#release', () => {
    test('drops the job\'s file', async () => {
      const { host } = aHost()
      await host.download('job-1', FILE_LINK)

      await host.release('job-1')

      await expect(host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(TransferError)
    })

    test('keeps the other jobs\' files', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)
      await host.download('job-2', FILE_LINK)

      await host.release('job-1')

      await host.upload('job-2', { folderPath: FOLDER_PATH, name: NAME })
      expect(cloud.documents).toHaveLength(1)
    })

    test('rejects with a TransferError for a job holding no file', async () => {
      const { host } = aHost()

      await expect(host.release('job-1')).rejects.toBeInstanceOf(TransferError)
    })
  })

  describe('#abort', () => {
    test('stops the job\'s running download, which rejects with a TransferError and holds nothing', async () => {
      const site = new FakeSite({ headers: PDF, chunks: CHUNKS, stallAfter: 1 })
      const { host } = aHost({ site })
      const download = host.download('job-1', FILE_LINK)
      await aMoment()

      await host.abort('job-1')

      await expect(download).rejects.toBeInstanceOf(TransferError)
      expect(site.stopped).toBe(true)
      await expect(host.release('job-1')).rejects.toBeInstanceOf(TransferError)
    })

    test('leaves a job with no download running as it is', async () => {
      const { host, cloud } = aHost()
      await host.download('job-1', FILE_LINK)

      await host.abort('job-1')

      await host.upload('job-1', { folderPath: FOLDER_PATH, name: NAME })
      expect(cloud.documents).toHaveLength(1)
    })
  })

  describe('#listen', () => {
    test('answers the background\'s commands, and sends it their progress', async () => {
      const { host, browser } = aHost()
      const background = browser.background()
      const progress = []
      background.onMessage.addListener((message) => { progress.push(message) })
      host.listen()

      const reply = await background.sendMessage(TransferCommand.download('job-1', FILE_LINK).toMessage())

      expect(reply).toEqual({ kind: 'transfer', ok: true, value: { jobId: 'job-1', size: 16, type: 'application/pdf' } })
      expect(progress).toEqual([
        { kind: 'transfer', progress: true, jobId: 'job-1', done: 8, total: 16 },
        { kind: 'transfer', progress: true, jobId: 'job-1', done: 16, total: 16 }
      ])
    })

    test('answers a failed command with its error', async () => {
      const { host, browser } = aHost()
      host.listen()

      const reply = await browser.background().sendMessage(TransferCommand.release('job-1').toMessage())

      expect(reply).toEqual({ kind: 'transfer', ok: false, error: expect.objectContaining({ name: TransferError.prototype.name }) })
    })

    test('refuses a command from outside YoLeo', async () => {
      const { host, browser, site } = aHost()
      host.listen()

      const reply = await browser.contentScript('https://site.example/').sendMessage(TransferCommand.download('job-1', FILE_LINK).toMessage())

      expect(reply).toBeUndefined()
      expect(site.requests).toEqual([])
    })

    test('leaves messages that are not transfer commands alone', async () => {
      const { host, browser } = aHost()
      host.listen()

      const reply = await browser.background().sendMessage({ kind: 'event', name: 'downloads.start' })

      expect(reply).toBeUndefined()
    })
  })
})
