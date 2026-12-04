import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'

describe('GraphqlOperation', () => {
  const query = 'mutation CreateFolder($input: CreateFolderInput!) {\n  createFolder(input: $input) {\n    id\n  }\n}'

  describe('constructor', () => {
    test('keeps its name and text', () => {
      const operation = new GraphqlOperation({ name: 'CreateFolder', query })

      expect(operation.name).toBe('CreateFolder')
      expect(operation.query).toBe(query)
    })
  })

  describe('#bodyFor', () => {
    test('is a JSON array holding the operation alone, as the web app sends it', () => {
      const variables = { input: { name: 'Books', parentId: 'root' } }

      expect(JSON.parse(new GraphqlOperation({ name: 'CreateFolder', query }).bodyFor(variables)))
        .toEqual([{ operationName: 'CreateFolder', variables, query }])
    })
  })

  describe('#isSignedOut', () => {
    test('is never true unless the operation says when', () => {
      expect(new GraphqlOperation({ name: 'CreateFolder', query }).isSignedOut({ createFolder: null })).toBe(false)
    })

    test('follows what the operation says', () => {
      const operation = new GraphqlOperation({ name: 'User', query, signedOutWhen: (data) => data.user === null })

      expect(operation.isSignedOut({ user: null })).toBe(true)
      expect(operation.isSignedOut({ user: { sub: 'auth0|account-fixture' } })).toBe(false)
    })
  })
})
