import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

describe('Account', () => {
  describe('constructor', () => {
    test('keeps its file system', () => {
      const fileSystem = new BaseApi.FileSystem()

      expect(new BaseApi.Account({ fileSystem }).fileSystem).toBe(fileSystem)
    })
  })

  describe('.name', () => {
    test('is BaseApi.Account', () => {
      expect(BaseApi.Account.name).toBe('BaseApi.Account')
    })
  })

  describe('#checkConnectivity', () => {
    test('fails until an API implements it', async () => {
      const account = new BaseApi.Account({ fileSystem: new BaseApi.FileSystem() })

      await expect(account.checkConnectivity()).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })
})
