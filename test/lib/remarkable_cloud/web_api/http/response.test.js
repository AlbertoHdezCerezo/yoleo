import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { HttpResponse } from '../../../../../src/lib/remarkable_cloud/web_api/http/response.js'
import { answer, RENEWED_URL } from '../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('HttpResponse', () => {
  describe('#status', () => {
    test('is the HTTP status', () => {
      expect(new HttpResponse('graphql User', answer({ status: 400 })).status).toBe(400)
    })
  })

  describe('#url', () => {
    test('is where the request ended, after the redirects', () => {
      expect(new HttpResponse('GET login', answer({ url: RENEWED_URL })).url).toBe(RENEWED_URL)
    })
  })

  describe('#json', () => {
    test('is the body, read as JSON', async () => {
      const response = new HttpResponse('graphql User', answer({ body: '[{"data":{"user":null}}]' }))

      await expect(response.json()).resolves.toEqual([{ data: { user: null } }])
    })

    test('fails with a ProtocolError when the body is not JSON', async () => {
      const response = new HttpResponse('graphql User', answer({ body: '<html></html>' }))

      await expect(response.json()).rejects.toThrow(WebApi.ProtocolError)
    })

    test('fails with a NetworkError when the answer breaks off', async () => {
      const broken = { status: 200, url: RENEWED_URL, text: async () => { throw new TypeError('network error') } }

      await expect(new HttpResponse('graphql User', broken).json()).rejects.toThrow(WebApi.NetworkError)
    })
  })
})
