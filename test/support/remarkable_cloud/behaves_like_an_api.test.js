import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { apiContract, behavesLikeAnApi } from './behaves_like_an_api.js'

const ERROR_KINDS = [
  'NetworkError',
  'AccessLostError',
  'ProtocolError',
  'CloudRejectedError',
  'FileTooLargeError',
  'DocumentGoneError'
]

// A small, complete API namespace called `name`: it implements every class
// and error kind, doing nothing.
function anApi (name) {
  class Account extends BaseApi.Account {
    static name = `${name}.Account`
    async checkConnectivity () {}
  }

  class FileSystem extends BaseApi.FileSystem {
    static name = `${name}.FileSystem`
    get topLevelFolder () { return new Folder({ id: 'root', name: 'My files', parentId: null }) }
    async listFolders () { return [] }
    async findDocumentById (id) { return null }
    async findDocumentsByIds (ids) { return ids.map(() => null) }
  }

  class Folder extends BaseApi.Folder {
    static name = `${name}.Folder`
    async createFolder (name) { return this }
    async upload (file, options) { return null }
  }

  class Document extends BaseApi.Document {
    static name = `${name}.Document`
    async rename (name) { return this }
    async moveTo (folder) { return this }
    async trash () { return this }
    async delete () {}
  }

  const errors = Object.fromEntries(ERROR_KINDS.map((kind) => {
    const Kind = class extends BaseApi[kind] {}
    Kind.prototype.name = `${name}.${kind}`
    return [kind, Kind]
  }))

  const Api = class extends BaseApi {}
  Object.defineProperty(Api, 'name', { value: name })
  return Object.assign(Api, { Account, FileSystem, Folder, Document }, errors)
}

// The titles of the checks the namespace fails.
const failedChecks = (namespace, options) => apiContract(namespace, options)
  .filter(([, check]) => {
    try {
      check()
      return false
    } catch {
      return true // the check threw: the namespace breaks it
    }
  })
  .map(([title]) => title)

describe('apiContract', () => {
  test('passes a complete namespace', () => {
    expect(failedChecks(anApi('CompleteApi'))).toEqual([])
  })

  test('fails a namespace without its own class', () => {
    const api = anApi('NoDocumentApi')
    delete api.Document

    expect(failedChecks(api)).toEqual([
      'defines NoDocumentApi.Document, extending BaseApi.Document',
      'NoDocumentApi.Document implements rename',
      'NoDocumentApi.Document implements moveTo',
      'NoDocumentApi.Document implements trash',
      'NoDocumentApi.Document implements delete'
    ])
  })

  test('fails a class that does not extend its BaseApi class', () => {
    const api = anApi('LooseFolderApi')
    api.Folder = class {
      static name = 'LooseFolderApi.Folder'
      async createFolder (name) { return this }
      async upload (file, options) { return null }
    }

    expect(failedChecks(api)).toEqual(['defines LooseFolderApi.Folder, extending BaseApi.Folder'])
  })

  test('fails a class not named after its namespace', () => {
    const api = anApi('UnnamedApi')
    Object.defineProperty(api.Account, 'name', { value: 'Account' })

    expect(failedChecks(api)).toEqual(['defines UnnamedApi.Account, extending BaseApi.Account'])
  })

  test('fails a class without a method', () => {
    const api = anApi('NoTrashApi')
    delete api.Document.prototype.trash

    expect(failedChecks(api)).toEqual(['NoTrashApi.Document implements trash'])
  })

  test('fails a class without a getter', () => {
    const api = anApi('NoTopLevelApi')
    delete api.FileSystem.prototype.topLevelFolder

    expect(failedChecks(api)).toEqual(['NoTopLevelApi.FileSystem implements topLevelFolder'])
  })

  test('fails a class whose getter is replaced by a setter alone', () => {
    const api = anApi('SetterOnlyApi')
    delete api.FileSystem.prototype.topLevelFolder
    // eslint-disable-next-line accessor-pairs -- a setter alone is the case under test
    Object.defineProperty(api.FileSystem.prototype, 'topLevelFolder', { set (folder) {}, configurable: true })

    expect(failedChecks(api)).toEqual(['SetterOnlyApi.FileSystem implements topLevelFolder'])
  })

  test('does not ask for a member BaseApi implements itself', () => {
    const titles = apiContract(anApi('PathApi')).map(([title]) => title)

    expect(titles.filter((title) => title.includes('findFolderByPath'))).toEqual([])
  })

  test('fails a namespace without its own error kind', () => {
    const api = anApi('NoNetworkErrorApi')
    delete api.NetworkError

    expect(failedChecks(api)).toEqual(['defines NoNetworkErrorApi.NetworkError, extending BaseApi.NetworkError'])
  })

  test('fails an error not named after its namespace', () => {
    const api = anApi('UnnamedErrorApi')
    api.ProtocolError.prototype.name = 'ProtocolError'

    expect(failedChecks(api)).toEqual(['defines UnnamedErrorApi.ProtocolError, extending BaseApi.ProtocolError'])
  })

  test('fails an error that changes whether its kind is retryable', () => {
    const api = anApi('RetryingApi')
    Object.defineProperty(api.ProtocolError.prototype, 'retryable', { get: () => true })

    expect(failedChecks(api)).toEqual(['defines RetryingApi.ProtocolError, extending BaseApi.ProtocolError'])
  })

  test('passes a namespace whose missing members are pending', () => {
    const api = anApi('UnfinishedApi')
    delete api.Document.prototype.trash
    delete api.FileSystem.prototype.topLevelFolder

    expect(failedChecks(api, { pending: ['Document#trash', 'FileSystem#topLevelFolder'] })).toEqual([])
  })

  test('fails a pending member that is implemented', () => {
    const api = anApi('StalePendingApi')

    expect(failedChecks(api, { pending: ['Document#trash'] }))
      .toEqual(['StalePendingApi.Document does not implement trash yet (pending)'])
  })

  test('fails a pending entry that names no member', () => {
    const api = anApi('MisspelledPendingApi')

    expect(failedChecks(api, { pending: ['Document#bin'] }))
      .toEqual(['pending Document#bin is a member BaseApi declares'])
  })
})

describe('behavesLikeAnApi', () => {
  behavesLikeAnApi(anApi('CompleteApi'))

  const unfinished = anApi('UnfinishedApi')
  delete unfinished.Folder.prototype.upload
  behavesLikeAnApi(unfinished, { pending: ['Folder#upload'] })
})
