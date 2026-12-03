import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

describe('FileSystem', () => {
  describe('.name', () => {
    test('is BaseApi.FileSystem', () => {
      expect(BaseApi.FileSystem.name).toBe('BaseApi.FileSystem')
    })
  })

  describe('#topLevelFolder', () => {
    test('fails until an API implements it', () => {
      expect(() => new BaseApi.FileSystem().topLevelFolder).toThrow(BaseApi.NotImplementedError)
    })
  })

  describe.each([
    ['listFolders', []],
    ['findFolderByPath', ['/Books']],
    ['findDocumentById', ['853d8ae4-c016-434f-a63a-eefc25ab40bd']]
  ])('#%s', (method, args) => {
    test('fails until an API implements it', async () => {
      await expect(new BaseApi.FileSystem()[method](...args)).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })
})
