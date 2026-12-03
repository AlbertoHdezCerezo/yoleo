import { FAKE, findLeaks, parseEventsLog, sanitiseHar } from '../../scripts/sanitise_capture.js'

// Everything below is made up for the test: no real token, id or address.
const OURS = '11111111-1111-4111-8111-111111111111'
const THEIRS = '22222222-2222-4222-8222-222222222222'
const EMAIL = 'someone@private.test'
const ACCOUNT = 'auth0|abcdefabcdefabcdefabcdef'

function base64url (value) {
  return Buffer.from(JSON.stringify(value)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function jwt (claims) {
  return `${base64url({ alg: 'none' })}.${base64url(claims)}.c2lnbmF0dXJl`
}

const DEVICE_TOKEN = jwt({ 'auth0-userid': ACCOUNT, 'device-id': '33333333-3333-4333-8333-333333333333', 'device-desc': 'browser-chrome' })
const SESSION_TOKEN = jwt({ sub: ACCOUNT, 'device-id': '33333333-3333-4333-8333-333333333333', exp: 2000000000, 'auth0-profile': { email: EMAIL } })

function entry ({ method = 'GET', url, requestHeaders = {}, requestBody, status = 200, responseHeaders = {}, responseBody = '', at = '2026-12-03T11:00:00.000Z' }) {
  const toList = headers => Object.entries(headers).map(([name, value]) => ({ name, value }))
  return {
    startedDateTime: at,
    request: { method, url, headers: toList(requestHeaders), postData: requestBody && { mimeType: requestHeaders['content-type'], text: requestBody } },
    response: { status, headers: toList(responseHeaders), content: { mimeType: responseHeaders['content-type'] || '', size: responseBody.length, text: responseBody } }
  }
}

const rootIndex = [
  '4',
  '0:.:2:1300',
  `${'a'.repeat(64)}:0:${OURS}:2:300`,
  `${'b'.repeat(64)}:0:${THEIRS}:4:1000`,
  ''
].join('\n')

const har = {
  log: {
    entries: [
      entry({ method: 'POST', url: 'https://webapp-prod.cloud.remarkable.engineering/token/json/2/user/new', requestHeaders: { authorization: `Bearer ${DEVICE_TOKEN}` }, responseHeaders: { 'content-type': 'text/plain' }, responseBody: SESSION_TOKEN }),
      entry({ url: 'https://internal.cloud.remarkable.com/sync/v3/files/' + 'c'.repeat(64), requestHeaders: { authorization: `Bearer ${SESSION_TOKEN}`, 'rm-filename': 'root.docSchema' }, responseHeaders: { 'content-type': 'text/plain' }, responseBody: rootIndex }),
      entry({ url: 'https://internal.cloud.remarkable.com/sync/v3/files/' + 'd'.repeat(64), requestHeaders: { authorization: `Bearer ${SESSION_TOKEN}`, 'rm-filename': `${THEIRS}.metadata` }, responseHeaders: { 'content-type': 'text/plain' }, responseBody: '{"visibleName":"My private diary"}' }),
      entry({ method: 'POST', url: 'https://app.remarkable.com/api/graphql', requestHeaders: { 'content-type': 'application/json', cookie: 'appSession.0=secret-cookie-value; rmMetaV2-user_id=tracking-value' }, requestBody: '[{"operationName":"User","variables":{},"query":"query User { user { name email sub } }"}]', responseHeaders: { 'content-type': 'application/json' }, responseBody: JSON.stringify([{ data: { user: { name: 'Jane Private', email: EMAIL, sub: ACCOUNT, __typename: 'User' } } }]) }),
      entry({ url: 'https://app.remarkable.com/api/events/url', responseHeaders: { 'content-type': 'application/json' }, responseBody: JSON.stringify({ sseUrl: `https://web.eu.tectonic.remarkable.com/doc/v2/events/${'e'.repeat(64)}` }) }),
      entry({ url: 'https://app.remarkable.com/assets/index-abc.js', responseHeaders: { 'content-type': 'text/javascript' }, responseBody: 'console.log(1)' }),
      entry({ url: 'https://example.org/other-site', responseHeaders: { 'content-type': 'text/plain' }, responseBody: 'not ours' }),
      entry({ url: 'https://internal.cloud.remarkable.com/sync/v4/root', at: '2026-12-03T12:00:00.000Z', responseHeaders: { 'content-type': 'application/json' }, responseBody: '{"hash":"x","generation":1,"schemaVersion":4}' })
    ]
  }
}

describe('sanitiseHar', () => {
  const { recording, secrets } = sanitiseHar(har, { scenario: 'test', keepIds: [OURS] })
  const text = JSON.stringify(recording)

  it('replaces tokens with placeholders', () => {
    expect(text).not.toContain(DEVICE_TOKEN)
    expect(text).not.toContain(SESSION_TOKEN)
    expect(recording.exchanges[0].request.headers.authorization).toBe('Bearer DEVICE-TOKEN')
    expect(recording.exchanges[0].response.body).toBe('SESSION-TOKEN')
  })

  it('replaces the e-mail address, the account id and the user name', () => {
    expect(text).not.toContain(EMAIL)
    expect(text).not.toContain(ACCOUNT)
    expect(text).not.toContain('Jane Private')
    const user = recording.exchanges.find(e => e.request.path === '/api/graphql').response.body[0].data.user
    expect(user).toEqual({ name: FAKE.userName, email: FAKE.email, sub: FAKE.accountId, __typename: 'User' })
  })

  it('keeps only the web login cookie, with its value replaced', () => {
    const cookie = recording.exchanges.find(e => e.request.path === '/api/graphql').request.headers.cookie
    expect(cookie).toBe('appSession.0=APPSESSION.0-COOKIE')
  })

  it('replaces the id in the events URL', () => {
    expect(text).toContain('/doc/v2/events/EVENTS-ID')
  })

  it('drops exchanges about items the capture did not create', () => {
    expect(text).not.toContain(THEIRS)
    expect(text).not.toContain('My private diary')
    expect(recording.droppedExchanges).toBe(1)
  })

  it('reduces an index to the kept items and recomputes the root info line', () => {
    const index = recording.exchanges.find(e => e.request.headers['rm-filename'] === 'root.docSchema')
    expect(index.response.body).toBe(['4', '0:.:1:300', `${'a'.repeat(64)}:0:${OURS}:2:300`, ''].join('\n'))
    expect(index.notes).toHaveLength(1)
  })

  it('drops static assets and other hosts', () => {
    expect(text).not.toContain('/assets/')
    expect(text).not.toContain('example.org')
  })

  it('leaves nothing for the leak check to find', () => {
    expect(findLeaks(JSON.stringify(recording, null, 2), secrets)).toEqual([])
  })

  it('keeps only the exchanges inside the time window', () => {
    const windowed = sanitiseHar(har, { scenario: 'test', keepIds: [OURS], from: '2026-12-03T11:30:00Z' }).recording
    expect(windowed.exchanges.map(e => e.request.path)).toEqual(['/sync/v4/root'])
  })
})

describe('findLeaks', () => {
  it('reports a secret, an e-mail address or a token left in the text', () => {
    const { secrets } = sanitiseHar(har, { scenario: 'test', keepIds: [OURS] })
    expect(findLeaks(`token ${DEVICE_TOKEN}`, secrets).length).toBeGreaterThan(0)
    expect(findLeaks('mail me at a.person@mail.test', secrets)).toEqual(['an e-mail address (mail.test)'])
    expect(findLeaks('test@example.com', secrets)).toEqual([])
  })
})

describe('parseEventsLog', () => {
  it('reads the events and their times from the addon log', () => {
    const log = [
      "## 12:35:49 OPEN web.eu.tectonic.remarkable.com/doc/v2/events/x status=200 headers={'content-type': 'text/event-stream'}",
      '## 12:35:49 CHUNK 120b',
      'event: libUpdate',
      'data: 1796297747801378',
      '',
      'event: libUpdateV2',
      `data: {"latestGeneration":1796297747801378,"entriesChanged":["${OURS}"]}`,
      ''
    ].join('\n')
    expect(parseEventsLog(log)).toEqual([
      { at: '12:35:49', event: 'libUpdate', data: '1796297747801378' },
      { at: '12:35:49', event: 'libUpdateV2', data: `{"latestGeneration":1796297747801378,"entriesChanged":["${OURS}"]}` }
    ])
  })
})
