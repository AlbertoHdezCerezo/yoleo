import { readFileSync } from 'node:fs'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { behavesLikeAnApi } from '../../../support/remarkable_cloud/behaves_like_an_api.js'
import {
  FAKE_USER,
  LOGIN_URL,
  memoryLogger,
  webCloudStub
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

const MANIFEST = JSON.parse(readFileSync(new URL('../../../../src/manifest.json', import.meta.url), 'utf8'))

// The origins the manifest lets the extension reach, on every browser.
const GRANTED_ORIGINS = [...MANIFEST['chromium:host_permissions'], ...MANIFEST['firefox:permissions']]
  .map((pattern) => new URL(pattern.replace('*', '')).origin)

// The members later tickets implement; each removes its own (see
// docs/design/remarkable-cloud.md, "WebApi").
behavesLikeAnApi(WebApi, {
  pending: [
    'FileSystem#topLevelFolder',
    'FileSystem#listFolders',
    'FileSystem#findFolderByPath',
    'FileSystem#findDocumentById',
    'Folder#createFolder',
    'Folder#upload',
    'Document#rename',
    'Document#moveTo',
    'Document#trash',
    'Document#delete'
  ]
})

describe('WebApi', () => {
  describe('.name', () => {
    test('is WebApi', () => {
      expect(WebApi.name).toBe('WebApi')
    })
  })

  describe('.connect', () => {
    const connect = (cloud) => {
      const { logger, store } = memoryLogger()
      return { store, connecting: WebApi.connect({ logger, fetch: cloud.fetch }) }
    }

    test('returns the signed-in account, with its id, e-mail address and file system', async () => {
      const account = await connect(webCloudStub()).connecting

      expect(account).toBeInstanceOf(WebApi.Account)
      expect(account.id).toBe(FAKE_USER.sub)
      expect(account.email).toBe(FAKE_USER.email)
      expect(account.fileSystem).toBeInstanceOf(WebApi.FileSystem)
    })

    test('renews the web session when nobody is signed in, and connects', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const account = await connect(cloud).connecting

      expect(account.id).toBe(FAKE_USER.sub)
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test('fails with an AccessLostError, signed out, when the user must sign in again', async () => {
      await expect(connect(webCloudStub({ signedIn: false, login: 'signed-out' })).connecting)
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
    })

    test('fails with an AccessLostError, without looping, when still signed out after renewing', async () => {
      const cloud = webCloudStub({ signedIn: false, login: 'renews-without-signing-in' })

      await expect(connect(cloud).connecting).rejects.toThrow(expect.objectContaining({ reason: 'signed-out' }))
      expect(cloud.requests).toHaveLength(3) // User, the login, User again
    })

    test('only reaches hosts the manifest grants, over HTTPS, with the browser\'s web session', async () => {
      const cloud = webCloudStub({ signedIn: false })

      await connect(cloud).connecting

      expect(cloud.requests.length).toBeGreaterThan(0)
      cloud.requests.forEach(({ url, credentials }) => {
        expect(new URL(url).protocol).toBe('https:')
        expect(GRANTED_ORIGINS).toContain(new URL(url).origin)
        expect(credentials).toBe('include')
      })
    })

    test('logs neither the e-mail address nor a cookie', async () => {
      const { store, connecting } = connect(webCloudStub({ signedIn: false }))
      await connecting

      expect(store.list().length).toBeGreaterThan(0)
      store.list().forEach(({ content, context }) => {
        const logged = JSON.stringify({ content, context })
        expect(logged).not.toContain(FAKE_USER.email)
        expect(logged).not.toMatch(/appSession|cookie/i)
      })
    })
  })
})
