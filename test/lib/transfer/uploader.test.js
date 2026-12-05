/** @jest-environment node */
import { jest } from '@jest/globals'
import { Uploader } from '../../../src/lib/transfer/index.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeApi, FakeCloud } from '../../support/remarkable_cloud/fake_api.js'

const NAME = 'Attention is all you need'
const FOLDER_PATH = '/YoLeo/Papers'
const FILE = new Blob(['%PDF-1.7 fixture'], { type: 'application/pdf' })

// An Uploader, the store of its logs, and an account of `cloud` to send to.
async function anUploader (cloud) {
  const store = new MemoryLogStore()
  const uploader = new Uploader({ logger: new Logger({ store }) })
  const account = await FakeApi.connect({ logger: new Logger({ store: new MemoryLogStore() }), cloud })
  return { uploader, store, account }
}

// The folder's path in `cloud`, from its id: what a spec compares a document's place with.
function pathOf (cloud, folderId) {
  const folder = cloud.folders.find(({ id }) => id === folderId)
  return folder ? `${pathOf(cloud, folder.parentId)}/${folder.name}` : ''
}

describe('Uploader', () => {
  describe('#upload', () => {
    test('places the document in an existing folder under the name', async () => {
      const cloud = new FakeCloud({ folders: [FOLDER_PATH] })
      const { uploader, account } = await anUploader(cloud)

      const document = await uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.documents).toEqual([{ id: document.id, name: NAME, folderId: document.folderId, file: FILE }])
      expect(pathOf(cloud, document.folderId)).toBe(FOLDER_PATH)
      expect(cloud.folders).toHaveLength(2)
    })

    test('places the document at the top level for \'/\'', async () => {
      const cloud = new FakeCloud()
      const { uploader, account } = await anUploader(cloud)

      const document = await uploader.upload(FILE, { account, folderPath: '/', name: NAME })

      expect(cloud.documents).toEqual([expect.objectContaining({ id: document.id, name: NAME, folderId: null })])
      expect(cloud.folders).toEqual([])
    })

    test('creates every level of the path when none exists', async () => {
      const cloud = new FakeCloud()
      const { uploader, account } = await anUploader(cloud)

      const document = await uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })

      expect(cloud.folders.map(({ id }) => pathOf(cloud, id))).toEqual(['/YoLeo', FOLDER_PATH])
      expect(pathOf(cloud, document.folderId)).toBe(FOLDER_PATH)
    })

    test('creates only the missing levels, keeping the existing ones', async () => {
      const cloud = new FakeCloud({ folders: ['/YoLeo/Books'] })
      const [yoleo, books] = cloud.folders
      const { uploader, account } = await anUploader(cloud)

      const document = await uploader.upload(FILE, { account, folderPath: '/YoLeo/Papers/2017', name: NAME })

      const [, , papers, year] = cloud.folders
      expect(cloud.folders).toEqual([
        yoleo,
        books,
        expect.objectContaining({ name: 'Papers', parentId: yoleo.id }),
        expect.objectContaining({ name: '2017', parentId: papers.id })
      ])
      expect(document.folderId).toBe(year.id)
    })

    test('reports the progress in bytes of the file\'s size, ending at the total', async () => {
      const cloud = new FakeCloud({ folders: [FOLDER_PATH] })
      const { uploader, account } = await anUploader(cloud)
      const onProgress = jest.fn()

      await uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME, onProgress })

      expect(onProgress.mock.calls).toEqual([
        [{ done: FILE.size / 2, total: FILE.size }],
        [{ done: FILE.size, total: FILE.size }]
      ])
    })

    describe('when the cloud fails', () => {
      test.each([
        ['finding the folder', 'FileSystem#listFolders', new FakeApi.NetworkError('the cloud did not answer')],
        ['creating a folder', 'Folder#createFolder', new FakeApi.CloudRejectedError('the cloud refused')],
        ['sending the file', 'Folder#upload', new FakeApi.AccessLostError('signed out', { reason: 'signed-out' })]
      ])('rejects with the cloud\'s error, unchanged, when %s fails', async (_, member, error) => {
        const cloud = new FakeCloud({ folders: ['/YoLeo'] })
        cloud.failNext(member, error)
        const { uploader, account } = await anUploader(cloud)

        await expect(uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })).rejects.toBe(error)
      })

      test('passes a file too large through, unchanged', async () => {
        const cloud = new FakeCloud({ folders: [FOLDER_PATH], maxFileSize: FILE.size - 1 })
        const { uploader, account } = await anUploader(cloud)

        await expect(uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })).rejects.toBeInstanceOf(FakeApi.FileTooLargeError)
      })
    })

    describe('logging', () => {
      test('logs the folders found and created, and the file sent, in the transfer area', async () => {
        const cloud = new FakeCloud({ folders: ['/YoLeo'] })
        const { uploader, store, account } = await anUploader(cloud)

        await uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })

        expect(store.list()).toEqual([
          expect.objectContaining({ level: 'info', context: { area: 'transfer' } }),
          expect.objectContaining({ level: 'info', context: { area: 'transfer' } }),
          expect.objectContaining({ level: 'info', context: { area: 'transfer' } })
        ])
      })

      test('never logs the folder path nor the name', async () => {
        const cloud = new FakeCloud({ folders: ['/YoLeo'] })
        const { uploader, store, account } = await anUploader(cloud)

        await uploader.upload(FILE, { account, folderPath: FOLDER_PATH, name: NAME })

        const secrets = ['YoLeo', 'Papers', NAME]
        store.list().forEach(({ content }) => secrets.forEach((secret) => expect(content).not.toContain(secret)))
      })
    })
  })
})
