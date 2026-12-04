import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

describe('Account', () => {
  const attributes = { id: 'auth0|account-fixture', email: 'reader@example.com', fileSystem: new BaseApi.FileSystem({ logger: new Logger({ store: new MemoryLogStore() }) }) }

  describe('constructor', () => {
    test('keeps its id, e-mail address and file system', () => {
      const account = new BaseApi.Account(attributes)

      expect(account.id).toBe('auth0|account-fixture')
      expect(account.email).toBe('reader@example.com')
      expect(account.fileSystem).toBe(attributes.fileSystem)
    })

    test('refuses an empty id', () => {
      expect(() => new BaseApi.Account({ ...attributes, id: '' })).toThrow(BaseApi.ArgumentError)
    })

    test('refuses an empty e-mail address', () => {
      expect(() => new BaseApi.Account({ ...attributes, email: '' })).toThrow(BaseApi.ArgumentError)
    })
  })

  describe('.name', () => {
    test('is BaseApi.Account', () => {
      expect(BaseApi.Account.name).toBe('BaseApi.Account')
    })
  })

  describe('#checkConnectivity', () => {
    test('fails until an API implements it', async () => {
      const account = new BaseApi.Account(attributes)

      await expect(account.checkConnectivity()).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })
})
