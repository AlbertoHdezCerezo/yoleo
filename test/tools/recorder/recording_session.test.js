import { jest } from '@jest/globals'
import { RecordingSession } from '../../../tools/recorder/recording_session.js'
import { SafeguardError, accountFingerprint } from '../../../tools/recorder/safeguards.js'
import { settled } from '../../support/fake_timers.js'
import { leaksIn } from '../../support/remarkable_cloud/sanitise_recording.js'
import { uploadPdf } from '../../support/remarkable_cloud/scenarios/upload_pdf.js'
import { FAKE_USER, GRAPHQL_URL, LOGIN_URL, answeringWithResponses, operationsSent, webCloudStub } from '../../support/remarkable_cloud/web_cloud_stub.js'

const TEST_FOLDER = { id: '11111111-0000-4000-8000-000000000001', type: 'folder', name: 'YoLeo-test', parentId: null }
const PRIVATE = { id: '22222222-0000-4000-8000-000000000001', type: 'folder', name: 'My private folder', parentId: null }
const PRIVATE_DOCUMENT = { id: '22222222-0000-4000-8000-000000000002', type: 'document', name: 'My private diary', parentId: PRIVATE.id }
const LIBRARY = [TEST_FOLDER, PRIVATE, PRIVATE_DOCUMENT]

// A session on the stub, recording for the stub's account unless told otherwise.
async function aSession ({ library = LIBRARY, fingerprintOf = FAKE_USER.sub, signedIn = true, login = 'renews' } = {}) {
  const stub = webCloudStub({ library, signedIn, login })
  const session = new RecordingSession({ fetch: answeringWithResponses(stub).fetch })
  const recorded = { accountFingerprint: await accountFingerprint(fingerprintOf) }
  return { stub, session, recorded }
}

describe('RecordingSession', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
  afterEach(() => jest.useRealTimers())

  describe('#isSignedIn', () => {
    test('is true while signed in', async () => {
      const { session } = await aSession()

      expect(await settled(session.isSignedIn())).toBe(true)
    })

    test('is false when signed out, renewing nothing: the recorder renews as a page load', async () => {
      const { stub, session } = await aSession({ signedIn: false })

      expect(await settled(session.isSignedIn())).toBe(false)
      expect(stub.requests.map(({ url }) => url)).not.toContain(LOGIN_URL)
    })

    test.each([
      ['an error object', { status: 401, body: '{"message":"Unauthorized"}' }],
      ['a page', { status: 200, body: '<html></html>' }]
    ])('is false when signed out answers %s instead of a list', async (_, { status, body }) => {
      const stub = webCloudStub({ signedIn: false })
      const answeringSignedOut = async (url, init) => (url === GRAPHQL_URL ? { status, url, text: async () => body } : stub.fetch(url, init))
      const session = new RecordingSession({ fetch: answeringWithResponses({ ...stub, fetch: answeringSignedOut }).fetch })

      expect(await settled(session.isSignedIn())).toBe(false)
    })
  })

  describe('#record', () => {
    test('records the scenario in a workspace inside /YoLeo-test, and leaves the library as it was', async () => {
      const { stub, session, recorded } = await aSession()

      const recording = JSON.parse(await settled(session.record(uploadPdf, recorded)))

      expect(recording.scenario).toBe('upload-pdf')
      expect(leaksIn(recording)).toEqual([])
      expect(stub.library).toEqual(LIBRARY)
    })

    test('first moves to the trash the workspaces earlier runs left in /YoLeo-test', async () => {
      const leftover = { id: '11111111-0000-4000-8000-000000000003', type: 'folder', name: 'Recording rename 2026-12-07T09:42:13.358Z', parentId: TEST_FOLDER.id }
      const { stub, session, recorded } = await aSession({ library: [...LIBRARY, leftover] })

      await settled(session.record(uploadPdf, recorded))

      expect(stub.library.find(({ id }) => id === leftover.id).parentId).toBe('trash')
    })

    test('stops before writing anything when another account is signed in', async () => {
      const { stub, session, recorded } = await aSession({ fingerprintOf: 'auth0|another' })

      await expect(settled(session.record(uploadPdf, recorded))).rejects.toThrow(SafeguardError)
      expect(operationsSent(stub.requests)).not.toContain('CreateFolder')
      expect(stub.library).toEqual(LIBRARY)
    })

    test('stops before writing anything without one top-level /YoLeo-test', async () => {
      const { stub, session, recorded } = await aSession({ library: [PRIVATE] })

      await expect(settled(session.record(uploadPdf, recorded))).rejects.toThrow(SafeguardError)
      expect(operationsSent(stub.requests)).not.toContain('CreateFolder')
    })

    test('removes the workspace and what the run created when the scenario fails', async () => {
      const { stub, session, recorded } = await aSession()
      const failure = new Error('the scenario failed')
      const failing = {
        name: 'failing',
        run: async ({ workspace }) => {
          await workspace.createFolder('Created before failing')
          throw failure
        }
      }

      await expect(settled(session.record(failing, recorded))).rejects.toBe(failure)
      expect(stub.library).toEqual(LIBRARY)
    })

    test('saves nothing when the safeguards refused a request', async () => {
      const { stub, session, recorded } = await aSession()
      const writingOutside = {
        name: 'writing-outside',
        run: ({ account }) => account.fileSystem.topLevelFolder.createFolder('Outside').catch(() => null)
      }

      await expect(settled(session.record(writingOutside, recorded))).rejects.toThrow(SafeguardError)
      expect(stub.library).toEqual(LIBRARY)
    })

    test('stops, naming the workspace, when it could not be removed', async () => {
      const stub = webCloudStub({ library: LIBRARY })
      const failingDelete = async (url, init) => (init?.body?.includes('"DeleteFilesRecursively"') ? { status: 503, url, text: async () => '' } : stub.fetch(url, init))
      const session = new RecordingSession({ fetch: answeringWithResponses({ ...stub, fetch: failingDelete }).fetch })
      const recorded = { accountFingerprint: await accountFingerprint(FAKE_USER.sub) }

      await expect(settled(session.record(uploadPdf, recorded))).rejects.toMatchObject({ name: 'SafeguardError', cause: expect.any(Error) })
    })

    test('saves nothing when a folder outside /YoLeo-test changed during the run', async () => {
      const { stub, session, recorded } = await aSession()
      const meanwhile = {
        name: 'meanwhile',
        run: async () => { stub.library.find(({ id }) => id === PRIVATE.id).name = 'Renamed on another device' }
      }

      await expect(settled(session.record(meanwhile, recorded))).rejects.toThrow(SafeguardError)
    })
  })

  describe('#accountFingerprint', () => {
    test('is the fingerprint of the signed-in account, never its id', async () => {
      const { session } = await aSession()

      const fingerprint = await settled(session.accountFingerprint())

      expect(fingerprint).toBe(await accountFingerprint(FAKE_USER.sub))
      expect(fingerprint).not.toContain(FAKE_USER.sub)
    })
  })
})
