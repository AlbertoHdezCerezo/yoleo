import { FAKE, Secrets, idsCreatedIn, leaksIn, sanitiseRecording } from './sanitise_recording.js'

// Everything below is made up for the test: no real token, id, name or address.
const WORKSPACE = '11111111-1111-4111-8111-111111111111'
const NEW_FOLDER = '22222222-2222-4222-8222-222222222222'
const NEW_DOCUMENT = '33333333-3333-4333-8333-333333333333'
const THEIRS = '44444444-4444-4444-8444-444444444444'
const THEIR_PARENT = '55555555-5555-4555-8555-555555555555'
const UPLOAD = '66666666-6666-4666-8666-666666666666'
const EMAIL = 'someone@private.test'
const ACCOUNT = 'auth0|abcdefabcdefabcdefabcdef'
const PRIVATE_NAME = 'My private diary'
const UPLOAD_TOKEN = 'upload-token-made-up-for-the-test'
const SIGNATURE = 'a1b2c3d4e5f6a1b2c3d4e5f6'
const EVENTS_ID = 'e'.repeat(64)
const LOGIN_STATE = 'login-state-made-up'
const TOKEN = 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.c2ln'

const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'
const STORAGE_URL = `https://storage.googleapis.com/rm-client-file-imports-x/uploads%2F${UPLOAD}?X-Goog-Expires=300&X-Goog-Signature=${SIGNATURE}`
const STREAM_URL = `https://web.eu.tectonic.remarkable.com/doc/v2/events/${EVENTS_ID}`

const graphql = (operationName, variables, answer) => ({
  request: { method: 'POST', url: GRAPHQL_URL, headers: { 'content-type': 'application/json', cookie: 'appSession=x' }, json: [{ operationName, variables, query: `query ${operationName} { … }` }] },
  response: { status: 200, url: GRAPHQL_URL, headers: { 'content-type': 'application/json', 'x-request-id': 'r-1' }, json: [answer] }
})

const folder = (id, name, parentId) => ({ __typename: 'Folder', id, name, parentId })

/** A recording as the recorder writes it down, before it is sanitised: every kind of secret is in it. */
const rawRecording = ({ createdName = 'Recorded folder' } = {}) => ({
  scenario: 'made-up',
  recordedAt: '2026-12-05',
  workspaceId: WORKSPACE,
  exchanges: [
    graphql('User', {}, { data: { user: { __typename: 'User', sub: ACCOUNT, email: EMAIL, name: 'Jane Private' } } }),
    graphql('Folders', { limit: 100, offset: 0 }, {
      data: { folders: { nodes: [folder(WORKSPACE, 'Workspace', THEIR_PARENT), folder(THEIRS, PRIVATE_NAME, THEIR_PARENT)], pageInfo: { hasNext: false } } }
    }),
    graphql('CreateFolder', { input: { name: createdName, parentId: WORKSPACE } }, { data: { createFolder: folder(NEW_FOLDER, createdName, WORKSPACE) } }),
    graphql('GenerateUploadUrl', { input: { contentType: 'application/pdf', contentLength: 589 } }, {
      data: { generateUploadUrl: { uploadUrl: STORAGE_URL, gcsPath: `uploads/${UPLOAD}`, uploadToken: UPLOAD_TOKEN } }
    }),
    {
      request: { method: 'PUT', url: STORAGE_URL, headers: { 'content-type': 'application/pdf', authorization: `Bearer ${TOKEN}` }, binary: { bytes: 589 } },
      response: { status: 200, url: STORAGE_URL, headers: { 'set-cookie': 'x=y' }, text: '' }
    },
    graphql('CompleteUpload', { input: { gcsPath: `uploads/${UPLOAD}`, uploadToken: UPLOAD_TOKEN, parentId: WORKSPACE } }, { data: { completeUpload: NEW_DOCUMENT } }),
    {
      request: { method: 'GET', url: 'https://app.remarkable.com/api/events/url', headers: {} },
      response: { status: 200, url: 'https://app.remarkable.com/api/events/url', headers: { 'content-type': 'application/json' }, json: { sseUrl: STREAM_URL } }
    },
    {
      request: { method: 'GET', url: STREAM_URL, headers: { accept: 'text/event-stream' } },
      response: {
        status: 200,
        url: STREAM_URL,
        headers: { 'content-type': 'text/event-stream' },
        stream: { chunks: [{ afterMs: 1200, text: `event: libUpdateV2\ndata: {"latestGeneration":2,"entriesChanged":["${NEW_FOLDER}","${THEIRS}"]}\n\n` }], end: 'open' }
      }
    },
    {
      request: { method: 'GET', url: 'https://app.remarkable.com/api/auth/login?returnTo=%2F', headers: {} },
      response: { status: 200, url: `https://auth.remarkable.com/u/login/identifier?state=${LOGIN_STATE}`, headers: { 'content-type': 'text/html' }, text: `<html>${EMAIL}</html>` }
    }
  ]
})

const SECRETS = [EMAIL, ACCOUNT, 'Jane Private', PRIVATE_NAME, THEIRS, THEIR_PARENT, UPLOAD, UPLOAD_TOKEN, SIGNATURE, EVENTS_ID, LOGIN_STATE, TOKEN, 'appSession', 'r-1']

const answerOf = (recording, index) => recording.exchanges[index].response.json[0].data
const requestOf = (recording, index) => recording.exchanges[index].request

describe('sanitiseRecording', () => {
  const { recording, leaks } = sanitiseRecording(rawRecording())
  const text = JSON.stringify(recording)

  test('leaves nothing to report', () => {
    expect(leaks).toEqual([])
  })

  test.each(SECRETS)('takes out %s', (secret) => {
    expect(text).not.toContain(secret)
  })

  test('gives the account the fake id, e-mail address and name', () => {
    expect(answerOf(recording, 0).user).toEqual({ __typename: 'User', sub: FAKE.accountId, email: FAKE.email, name: FAKE.userName })
  })

  test('keeps the ids and names of what the run created', () => {
    expect(answerOf(recording, 1).folders.nodes[0]).toMatchObject({ id: WORKSPACE, name: 'Workspace' })
    expect(answerOf(recording, 2).createFolder).toMatchObject({ id: NEW_FOLDER, name: 'Recorded folder', parentId: WORKSPACE })
    expect(answerOf(recording, 5).completeUpload).toBe(NEW_DOCUMENT)
  })

  test('gives another item a fake id and a fake name, the same everywhere', () => {
    const [workspace, theirs] = answerOf(recording, 1).folders.nodes

    expect(theirs.name).toBe('Folder 1')
    expect(theirs.id).toMatch(/^00000000-0000-4000-8000-\d{12}$/)
    expect(workspace.parentId).toBe(theirs.parentId)
    expect(workspace.parentId).not.toBe(theirs.id)
    expect(recording.exchanges[7].response.stream.chunks[0].text).toContain(theirs.id)
  })

  test('replaces the upload token with the same placeholder in the answer and in the request that uses it', () => {
    expect(answerOf(recording, 3).generateUploadUrl.uploadToken).toBe('UPLOAD-TOKEN')
    expect(requestOf(recording, 5).json[0].variables.input.uploadToken).toBe('UPLOAD-TOKEN')
  })

  test('redacts the query of the signed storage address, the same in the answer and in the PUT', () => {
    const { uploadUrl } = answerOf(recording, 3).generateUploadUrl
    const address = new URL(uploadUrl)

    expect([...address.searchParams.values()]).toEqual(['REDACTED', 'REDACTED'])
    expect(requestOf(recording, 4).url).toBe(uploadUrl)
  })

  test('replaces the events address\'s id, the same in the answer and in the stream\'s request', () => {
    const { sseUrl } = recording.exchanges[6].response.json

    expect(sseUrl).toBe('https://web.eu.tectonic.remarkable.com/doc/v2/events/EVENTS-ID')
    expect(requestOf(recording, 7).url).toBe(sseUrl)
  })

  test('redacts the login\'s state in the address it ended at', () => {
    expect(recording.exchanges[8].response.url).toBe('https://auth.remarkable.com/u/login/identifier?state=REDACTED')
  })

  test('keeps only the headers on the allowlist, never a cookie', () => {
    expect(requestOf(recording, 0).headers).toEqual({ 'content-type': 'application/json' })
    expect(recording.exchanges[0].response.headers).toEqual({ 'content-type': 'application/json' })
    expect(recording.exchanges[4].response.headers).toEqual({})
  })

  test('keeps a file\'s size, and drops a body that is neither JSON nor an event stream', () => {
    expect(requestOf(recording, 4).binary).toEqual({ bytes: 589 })
    expect(recording.exchanges[4].response).not.toHaveProperty('text')
    expect(recording.exchanges[8].response).not.toHaveProperty('text')
  })

  describe('in a listing of folders', () => {
    const OUTSIDE = '77777777-7777-4777-8777-777777777777'
    const OUTSIDE_CHILD = '88888888-8888-4888-8888-888888888888'
    const listing = (...nodes) => graphql('Folders', { limit: 100, offset: 0 }, { data: { folders: { nodes, pageInfo: { hasNext: false } } } })
    const sanitisedListings = (...pages) => sanitiseRecording({ ...rawRecording(), exchanges: pages.map((nodes) => listing(...nodes)) }).recording
      .exchanges.map(({ response }) => response.json[0].data.folders.nodes)

    test('keeps only the workspace\'s parent (/YoLeo-test) and what is inside it', () => {
      const [nodes] = sanitisedListings([
        folder(WORKSPACE, 'Workspace', THEIR_PARENT),
        folder(THEIR_PARENT, 'YoLeo-test', null),
        folder(THEIRS, PRIVATE_NAME, THEIR_PARENT),
        folder(OUTSIDE, 'Not a test folder', null),
        folder(OUTSIDE_CHILD, 'Inside it', OUTSIDE)
      ])

      expect(nodes.map(({ name }) => name)).toEqual(['Workspace', 'Folder 1', 'Folder 2'])
      expect(JSON.stringify(nodes)).not.toMatch(/Not a test folder|Inside it/)
    })

    test('keeps one fake folder in the trash, different on each page, for a page left empty', () => {
      const [first, second] = sanitisedListings(
        [folder(OUTSIDE, 'Not a test folder', null)],
        [folder(OUTSIDE_CHILD, 'Inside it', OUTSIDE)]
      )

      expect(first).toEqual([expect.objectContaining({ parentId: 'trash' })])
      expect(second).toEqual([expect.objectContaining({ parentId: 'trash' })])
      expect(first[0].id).not.toBe(second[0].id)
    })
  })

  test('reports a hidden name that is still present, without naming it', () => {
    const { leaks: found } = sanitiseRecording(rawRecording({ createdName: PRIVATE_NAME }))

    expect(found).not.toEqual([])
    expect(found.join('\n')).not.toContain(PRIVATE_NAME)
  })
})

describe('leaksIn', () => {
  const { recording } = sanitiseRecording(rawRecording())
  const [sanitisedUser] = recording.exchanges
  const withAnswer = (data) => ({
    ...recording,
    exchanges: [...recording.exchanges, { ...sanitisedUser, response: { ...sanitisedUser.response, json: [{ data }] } }]
  })

  test('finds nothing in a sanitised recording', () => {
    expect(leaksIn(recording)).toEqual([])
  })

  test.each([
    ['an e-mail address', withAnswer({ note: EMAIL })],
    ['a token', withAnswer({ note: TOKEN })],
    ['a 64-hex events id', withAnswer({ note: STREAM_URL })],
    ['an id of another item', withAnswer({ note: THEIRS })],
    ['an unredacted storage address', withAnswer({ note: `https://storage.googleapis.com/rm-client-file-imports-x/f?X-Goog-Signature=${SIGNATURE}` })],
    ['a real user field', withAnswer({ user: { __typename: 'User', sub: ACCOUNT } })],
    ['the value of a secret key', withAnswer({ uploadToken: UPLOAD_TOKEN })],
    ['a real name of another item', withAnswer({ folder: folder('00000000-0000-4000-8000-000000000009', PRIVATE_NAME, null) })],
    ['a header off the allowlist', { ...recording, exchanges: [{ ...recording.exchanges[0], request: { ...requestOf(recording, 0), headers: { cookie: 'appSession=x' } } }] }],
    ['a body that is not JSON', { ...recording, exchanges: [{ ...recording.exchanges[0], response: { ...recording.exchanges[0].response, text: '<html></html>' } }] }]
  ])('finds %s, without quoting it', (_, leaking) => {
    const leaks = leaksIn(leaking)

    expect(leaks).toHaveLength(1)
    SECRETS.forEach((secret) => expect(leaks[0]).not.toContain(secret))
  })
})

describe('idsCreatedIn', () => {
  test('holds the workspace, and every folder and document the recording answers as new', () => {
    expect(idsCreatedIn(rawRecording())).toEqual(new Set([WORKSPACE, NEW_FOLDER, NEW_DOCUMENT]))
  })
})

describe('Secrets', () => {
  describe('#add', () => {
    test('keeps the first placeholder given for a value', () => {
      const secrets = new Secrets()
      secrets.add('a-long-secret', 'FIRST')

      expect(secrets.add('a-long-secret', 'SECOND')).toBe('FIRST')
    })

    test('ignores a value shorter than 6 characters', () => {
      const secrets = new Secrets()
      secrets.add('short', 'SHORT')

      expect(secrets.map.size).toBe(0)
    })
  })

  describe('#replaceIn', () => {
    test('replaces every secret, the longest first', () => {
      const secrets = new Secrets()
      secrets.add('secret-value', 'SHORTER')
      secrets.add('secret-value-longer', 'LONGER')

      expect(secrets.replaceIn('secret-value-longer and secret-value')).toBe('LONGER and SHORTER')
    })
  })
})
