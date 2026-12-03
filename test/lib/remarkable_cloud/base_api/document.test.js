import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'

const ATTRIBUTES = {
  id: '853d8ae4-c016-434f-a63a-eefc25ab40bd',
  name: 'Dune',
  folderId: null,
  inTrash: false
}

describe('Document', () => {
  describe('constructor', () => {
    test('keeps its id, name, folder and whether it is in the trash', () => {
      expect(new BaseApi.Document(ATTRIBUTES)).toMatchObject(ATTRIBUTES)
    })

    test('refuses an empty id', () => {
      expect(() => new BaseApi.Document({ ...ATTRIBUTES, id: '' })).toThrow(BaseApi.ArgumentError)
    })

    test('refuses an empty name', () => {
      expect(() => new BaseApi.Document({ ...ATTRIBUTES, name: '' })).toThrow(BaseApi.ArgumentError)
    })
  })

  describe('.name', () => {
    test('is BaseApi.Document', () => {
      expect(BaseApi.Document.name).toBe('BaseApi.Document')
    })
  })

  describe.each([
    ['rename', ['Dune (2021)']],
    ['moveTo', [new BaseApi.Folder({ id: 'a1b2c3d4-0000-4000-8000-000000000000', name: 'Books', parentId: null })]],
    ['trash', []],
    ['delete', []]
  ])('#%s', (method, args) => {
    test('fails until an API implements it', async () => {
      await expect(new BaseApi.Document(ATTRIBUTES)[method](...args)).rejects.toThrow(BaseApi.NotImplementedError)
    })
  })
})
