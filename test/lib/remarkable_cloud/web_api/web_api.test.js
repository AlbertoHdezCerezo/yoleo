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

// The match patterns the manifest grants, on every browser.
const GRANTED_PATTERNS = [...MANIFEST['chromium:host_permissions'], ...MANIFEST['firefox:permissions']]
  // Firefox's list also holds API permissions (`activeTab`): only the site patterns count
  .filter((permission) => permission.includes('://'))

// The origins the manifest lets the extension reach.
const GRANTED_ORIGINS = GRANTED_PATTERNS.map((pattern) => new URL(pattern.replace('*', '')).origin)

// Whether an address matches a granted pattern, `*` standing for anything.
const isGranted = (url) => GRANTED_PATTERNS.some((pattern) =>
  new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.?+^$|()[\]{}\\/]/g, '\\$&')).join('.*')}$`).test(url))

// Every member BaseApi declares is implemented: nothing is pending (see
// docs/design/remarkable-cloud.md, "The contract suite").
behavesLikeAnApi(WebApi)

describe('WebApi', () => {
  describe('.name', () => {
    test('is WebApi', () => {
      expect(WebApi.name).toBe('WebApi')
    })
  })

  describe('.FILE_SIZE_LIMIT', () => {
    test('is 200 MiB, the largest file the cloud accepts', () => {
      expect(WebApi.FILE_SIZE_LIMIT).toBe(209_715_200)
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

    test('sends an upload\'s file only to the storage buckets the manifest grants, without the web session', async () => {
      const cloud = webCloudStub()
      const { logger } = memoryLogger()
      const account = await WebApi.connect({ logger, fetch: cloud.fetch })

      await account.fileSystem.topLevelFolder.upload(new File(['%PDF-1.7 fixture'], 'Dune.pdf', { type: 'application/pdf' }))

      const [put] = cloud.requests.filter(({ method }) => method === 'PUT')
      expect(isGranted(put.url)).toBe(true)
      expect(put.credentials).toBe('omit')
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
