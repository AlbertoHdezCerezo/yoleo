import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { LibraryGenerationOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/library_generation_operation.js'
import {
  LOGIN_URL,
  RECORDED_GENERATION,
  webApiClients,
  webCloudStub
} from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('LibraryGenerationOperation', () => {
  describe('.text', () => {
    test('asks for the generation only, never for an item (SH-6)', () => {
      expect(LibraryGenerationOperation.text)
        .toBe('query LibraryGeneration($limit: Int!) { files(limit: $limit) { __typename generation } }')
    })
  })

  describe('GraphqlClient#run', () => {
    test('reads the library\'s generation', async () => {
      const { graphqlClient } = webApiClients({ fetch: webCloudStub().fetch })

      const { generation } = await graphqlClient.run(LibraryGenerationOperation, { limit: 1 })

      expect(generation).toBe(RECORDED_GENERATION)
    })

    test('renews the web session once when signed out, and reads it', async () => {
      const cloud = webCloudStub({ signedIn: false })
      const { graphqlClient } = webApiClients({ fetch: cloud.fetch })

      const { generation } = await graphqlClient.run(LibraryGenerationOperation, { limit: 1 })

      expect(generation).toBe(RECORDED_GENERATION)
      expect(cloud.requests.filter(({ url }) => url === LOGIN_URL)).toHaveLength(1)
    })

    test('fails with an AccessLostError when still signed out after renewing', async () => {
      const { graphqlClient } = webApiClients({ fetch: webCloudStub({ signedIn: false, login: 'renews-without-signing-in' }).fetch })

      await expect(graphqlClient.run(LibraryGenerationOperation, { limit: 1 })).rejects.toThrow(WebApi.AccessLostError)
    })
  })
})
