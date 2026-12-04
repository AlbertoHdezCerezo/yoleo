import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { Session } from '../../../../src/lib/remarkable_cloud/web_api/session.js'
import { HttpClient } from '../../../../src/lib/remarkable_cloud/web_api/http/client.js'
import {
  answer,
  LOGIN_URL,
  memoryLogger,
  RENEWED_URL,
  SIGN_IN_URL
} from '../../../support/remarkable_cloud/web_cloud_stub.js'

// A Session whose login request ends where `answerTheLogin` says. Every
// request is kept.
function aSession (answerTheLogin) {
  const requests = []
  const { logger, store } = memoryLogger()
  const fetch = async (url, init) => {
    requests.push({ url, ...init })
    await new Promise((resolve) => setTimeout(resolve, 0)) // the redirects take a moment
    return answerTheLogin()
  }

  return { session: new Session({ httpClient: new HttpClient({ logger, fetch }), logger }), requests, store }
}

const endingAt = (url) => () => answer({ url, body: '<html></html>' })

describe('Session', () => {
  describe('#renew', () => {
    test('renews the web session when the redirects end at the web app', async () => {
      const { session } = aSession(endingAt(RENEWED_URL))

      await expect(session.renew()).resolves.toBeUndefined()
    })

    test('goes through reMarkable\'s login with the browser\'s web session', async () => {
      const { session, requests } = aSession(endingAt(RENEWED_URL))

      await session.renew()

      expect(requests).toEqual([expect.objectContaining({ url: LOGIN_URL, method: 'GET', credentials: 'include' })])
    })

    test('fails with an AccessLostError, signed out, when the redirects end at the sign-in page', async () => {
      const { session } = aSession(endingAt(SIGN_IN_URL))

      await expect(session.renew())
        .rejects.toThrow(expect.objectContaining({ name: 'WebApi.AccessLostError', reason: 'signed-out' }))
    })

    test.each([
      ['another page of the web app', 'https://app.remarkable.com/myfiles'],
      ['another page of reMarkable\'s login', 'https://auth.remarkable.com/authorize?state=state-fixture'],
      ['another site', 'https://my.remarkable.com/'],
      ['no address at all', '']
    ])('fails with a ProtocolError when the redirects end at %s', async (_, url) => {
      const { session } = aSession(endingAt(url))

      await expect(session.renew()).rejects.toThrow(WebApi.ProtocolError)
    })

    test('fails with a NetworkError when reMarkable\'s login does not answer', async () => {
      const { session } = aSession(() => answer({ status: 503, url: LOGIN_URL }))

      await expect(session.renew()).rejects.toThrow(WebApi.NetworkError)
    })

    test('shares one renewal between the requests that ask at the same moment', async () => {
      const { session, requests } = aSession(endingAt(RENEWED_URL))

      await Promise.all([session.renew(), session.renew(), session.renew()])

      expect(requests).toHaveLength(1)
    })

    test('shares a failed renewal too', async () => {
      const { session, requests } = aSession(endingAt(SIGN_IN_URL))
      const renewals = await Promise.allSettled([session.renew(), session.renew()])

      expect(renewals.map(({ reason }) => reason.name)).toEqual(['WebApi.AccessLostError', 'WebApi.AccessLostError'])
      expect(requests).toHaveLength(1)
    })

    test('renews again once the last renewal is over', async () => {
      const { session, requests } = aSession(endingAt(RENEWED_URL))

      await session.renew()
      await session.renew()

      expect(requests).toHaveLength(2)
    })

    test('logs the renewal and how long it took', async () => {
      const { session, store } = aSession(endingAt(RENEWED_URL))

      await session.renew()

      expect(store.list().map(({ level, content }) => [level, content])).toEqual([
        ['info', 'signed out; renewing the web session'],
        ['info', expect.stringMatching(/^GET login: 200 in \d+ ms$/)],
        ['info', expect.stringMatching(/^web session renewed in \d+ ms$/)]
      ])
    })

    test('logs that the user must sign in again, without the address', async () => {
      const { session, store } = aSession(endingAt(SIGN_IN_URL))

      await session.renew().catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({
        level: 'warn',
        content: 'web session cannot be renewed: the user must sign in again'
      }))
      store.list().forEach(({ content }) => expect(content).not.toContain('state-fixture'))
    })
  })
})
