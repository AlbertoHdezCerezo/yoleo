import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

const ATTRIBUTES = { id: '853d8ae4-c016-434f-a63a-eefc25ab40bd', name: 'Books', parentId: null }

describe('Folder', () => {
  describe('constructor', () => {
    test('keeps its id, name and parent', () => {
      expect(new BaseApi.Folder(ATTRIBUTES)).toMatchObject(ATTRIBUTES)
    })

    test('refuses an empty id', () => {
      expect(() => new BaseApi.Folder({ ...ATTRIBUTES, id: '' })).toThrow(BaseApi.ArgumentError)
    })

    test('refuses an empty name', () => {
      expect(() => new BaseApi.Folder({ ...ATTRIBUTES, name: '' })).toThrow(BaseApi.ArgumentError)
    })
  })

  describe('.name', () => {
    test('is BaseApi.Folder', () => {
      expect(BaseApi.Folder.name).toBe('BaseApi.Folder')
    })
  })

  describe.each([
    ['createFolder', ['Novels']],
    ['upload', [new Blob(['%PDF-1.7']), { name: 'Dune' }]]
  ])('#%s', (method, args) => {
    test('fails until an API implements it', async () => {
      await expect(new BaseApi.Folder(ATTRIBUTES)[method](...args)).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })
})
