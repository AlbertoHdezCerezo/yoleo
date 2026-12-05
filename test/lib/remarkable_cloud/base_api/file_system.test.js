import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

const TOP_LEVEL = new BaseApi.Folder({ id: 'top', name: 'My files', parentId: null })
const BOOKS = new BaseApi.Folder({ id: 'b7d2', name: 'Books', parentId: null })
const NOVELS = new BaseApi.Folder({ id: 'c044', name: 'Novels', parentId: 'b7d2' })
const NOVELS_ELSEWHERE = new BaseApi.Folder({ id: 'e391', name: 'Novels', parentId: null })

// A small API's file system, over a fixed list of folders.
class ListedFileSystem extends BaseApi.FileSystem {
  #folders

  constructor ({ folders, logger }) {
    super({ logger })
    this.#folders = folders
  }

  get topLevelFolder () { return TOP_LEVEL }
  async listFolders () { return this.#folders }
}

const aLogger = () => {
  const store = new MemoryLogStore()
  return { logger: new Logger({ store }), store }
}

describe('FileSystem', () => {
  describe('.name', () => {
    test('is BaseApi.FileSystem', () => {
      expect(BaseApi.FileSystem.name).toBe('BaseApi.FileSystem')
    })
  })

  describe('#topLevelFolder', () => {
    test('fails until an API implements it', () => {
      expect(() => new BaseApi.FileSystem(aLogger()).topLevelFolder).toThrow(BaseApi.NotImplementedError)
    })
  })

  describe.each([
    ['listFolders', []],
    ['findDocumentById', ['853d8ae4-c016-434f-a63a-eefc25ab40bd']],
    ['findDocumentsByIds', [['853d8ae4-c016-434f-a63a-eefc25ab40bd']]]
  ])('#%s', (method, args) => {
    test('fails until an API implements it', async () => {
      await expect(new BaseApi.FileSystem(aLogger())[method](...args)).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })

  describe('#findFolderByPath', () => {
    const aFileSystem = (folders, logger = aLogger().logger) => new ListedFileSystem({ folders, logger })

    test('is the top level for /', async () => {
      expect(await aFileSystem([BOOKS]).findFolderByPath('/')).toBe(TOP_LEVEL)
    })

    test('is a folder at the top level', async () => {
      expect(await aFileSystem([BOOKS, NOVELS]).findFolderByPath('/Books')).toBe(BOOKS)
    })

    test('is a nested folder, level by level', async () => {
      expect(await aFileSystem([NOVELS_ELSEWHERE, BOOKS, NOVELS]).findFolderByPath('/Books/Novels')).toBe(NOVELS)
    })

    test('matches names exactly', async () => {
      expect(await aFileSystem([BOOKS]).findFolderByPath('/books')).toBeNull()
    })

    test('is null when a level is missing', async () => {
      expect(await aFileSystem([BOOKS, NOVELS]).findFolderByPath('/Comics/Novels')).toBeNull()
    })

    test('is null when the last level is missing', async () => {
      expect(await aFileSystem([BOOKS]).findFolderByPath('/Books/Novels')).toBeNull()
    })

    test('uses the folder with the smallest id among folders with the same name, and warns with ids only', async () => {
      const { logger, store } = aLogger()
      const later = new BaseApi.Folder({ id: 'f000', name: 'Novels', parentId: 'b7d2' })

      const folder = await aFileSystem([BOOKS, later, NOVELS], logger).findFolderByPath('/Books/Novels')

      expect(folder).toBe(NOVELS)
      expect(store.list()).toEqual([expect.objectContaining({
        level: 'warn',
        content: '2 folders named the same inside b7d2; using c044',
        context: { area: 'cloud' }
      })])
    })

    test('says a duplicate at the top level is at /', async () => {
      const { logger, store } = aLogger()
      const twin = new BaseApi.Folder({ id: 'a111', name: 'Books', parentId: null })

      expect(await aFileSystem([BOOKS, twin], logger).findFolderByPath('/Books')).toBe(twin)
      expect(store.list().map(({ content }) => content)).toEqual(['2 folders named the same at /; using a111'])
    })
  })
})
