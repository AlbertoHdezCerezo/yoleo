import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { HttpClient } from '../../../../../src/lib/remarkable_cloud/web_api/http/client.js'
import { HttpResponse } from '../../../../../src/lib/remarkable_cloud/web_api/http/response.js'
import { answer, GRAPHQL_URL, LOGIN_URL, memoryLogger, RENEWED_URL } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

// An HttpClient answering every request with `answerTheRequest`. Every request is kept.
function aClient (answerTheRequest, { timeoutMs } = {}) {
  const requests = []
  const { logger, store } = memoryLogger()
  const fetch = async (url, init) => {
    requests.push({ url, ...init })
    return answerTheRequest(url, init)
  }

  return { http: new HttpClient({ logger, fetch, timeoutMs }), requests, store }
}

const LOGIN = { label: 'GET login', url: LOGIN_URL }

describe('HttpClient', () => {
  describe('#send', () => {
    test('returns the answer where the redirects ended', async () => {
      const { http } = aClient(async () => answer({ url: RENEWED_URL }))
      const response = await http.send(LOGIN)

      expect(response).toBeInstanceOf(HttpResponse)
      expect(response.status).toBe(200)
      expect(response.url).toBe(RENEWED_URL)
    })

    test('sends a GET with the browser\'s web session unless told otherwise', async () => {
      const { http, requests } = aClient(async () => answer({ url: RENEWED_URL }))

      await http.send(LOGIN)

      expect(requests).toEqual([expect.objectContaining({ url: LOGIN_URL, method: 'GET', credentials: 'include', headers: {} })])
    })

    test('sends a JSON body with its method', async () => {
      const { http, requests } = aClient(async () => answer())

      await http.send({ label: 'graphql User', url: GRAPHQL_URL, method: 'POST', body: '[]' })

      expect(requests).toEqual([expect.objectContaining({
        url: GRAPHQL_URL,
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '[]'
      })])
    })

    test('sends a body of its own content type, without the web session, when told', async () => {
      const { http, requests } = aClient(async () => answer())
      const file = new Blob(['%PDF-1.7 fixture'])

      await http.send({ label: 'storage PUT', url: GRAPHQL_URL, method: 'PUT', body: file, contentType: 'application/pdf', credentials: 'omit' })

      expect(requests).toEqual([expect.objectContaining({
        method: 'PUT',
        credentials: 'omit',
        headers: { 'content-type': 'application/pdf' },
        body: file
      })])
    })

    test('fails with a NetworkError when there is no answer', async () => {
      const { http } = aClient(async () => { throw new TypeError('Failed to fetch') })

      await expect(http.send(LOGIN)).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with a NetworkError when the answer takes too long', async () => {
      const waitForTheTimeout = (_, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason))
      })
      const { http } = aClient(waitForTheTimeout, { timeoutMs: 10 })

      await expect(http.send(LOGIN)).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with a NetworkError when the answer takes longer than the request\'s own timeout', async () => {
      const waitForTheTimeout = (_, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason))
      })
      const { http } = aClient(waitForTheTimeout)

      await expect(http.send({ ...LOGIN, timeoutMs: 10 })).rejects.toThrow(WebApi.NetworkError)
    })

    test('waits as long as the request\'s own timeout, beyond the client\'s', async () => {
      const answerLate = () => new Promise((resolve) => setTimeout(() => resolve(answer({ url: RENEWED_URL })), 50))
      const { http } = aClient(answerLate, { timeoutMs: 10 })

      await expect(http.send({ ...LOGIN, timeoutMs: 1_000 })).resolves.toEqual(expect.objectContaining({ status: 200 }))
    })

    test.each([500, 502, 503])('fails with a NetworkError on HTTP %i', async (status) => {
      const { http } = aClient(async () => answer({ status, url: LOGIN_URL }))

      await expect(http.send(LOGIN)).rejects.toThrow(WebApi.NetworkError)
    })

    test('fails with a ProtocolError on HTTP 404', async () => {
      const { http } = aClient(async () => answer({ status: 404, url: LOGIN_URL }))

      await expect(http.send(LOGIN)).rejects.toThrow(WebApi.ProtocolError)
    })

    test.each([401, 400, 302])('returns any other answer as it is (HTTP %i)', async (status) => {
      const { http } = aClient(async () => answer({ status, url: LOGIN_URL }))

      await expect(http.send(LOGIN)).resolves.toEqual(expect.objectContaining({ status }))
    })

    test('logs what was requested, its status and how long it took', async () => {
      const { http, store } = aClient(async () => answer({ url: RENEWED_URL }))

      await http.send(LOGIN)

      expect(store.list()).toEqual([expect.objectContaining({
        level: 'info',
        content: expect.stringMatching(/^GET login: 200 in \d+ ms$/),
        context: { area: 'cloud' }
      })])
    })

    test.each([
      ['no answer', async () => { throw new TypeError('Failed to fetch') }, 'warn'],
      ['HTTP 503', async () => answer({ status: 503 }), 'warn'],
      ['HTTP 404', async () => answer({ status: 404 }), 'error']
    ])('logs a failure on %s', async (_, answerTheRequest, level) => {
      const { http, store } = aClient(answerTheRequest)

      await http.send(LOGIN).catch(() => {})

      expect(store.list().at(-1)).toEqual(expect.objectContaining({ level, content: expect.stringMatching(/^GET login: /) }))
    })
  })
})
