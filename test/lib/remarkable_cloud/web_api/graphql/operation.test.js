import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'

const CREATE_FOLDER = { field: 'createFolder', arguments: { input: 'CreateFolderInput!' }, returns: FolderNode }

// A rule that records its calls in `calls`, and fails when `fails`.
const aRule = (name, calls, { fails = false } = {}) => ({
  async validate (input, context) {
    calls.push({ name, input, context })
    if (fails) throw new WebApi.ArgumentError(`${name} failed`)
  }
})

describe('GraphqlOperation', () => {
  describe('.query', () => {
    test('is an operation sent as a query, with its text generated', () => {
      const operation = GraphqlOperation.query('User', { field: 'user', returns: UserNode })

      expect(operation).toMatchObject({ name: 'User', field: 'user', returns: UserNode, nullable: false })
      expect(operation.text).toBe('query User { user { __typename sub email } }')
    })

    test('keeps whether null is a valid answer', () => {
      expect(GraphqlOperation.query('User', { field: 'user', returns: UserNode, nullable: true }).nullable).toBe(true)
    })
  })

  describe('.mutation', () => {
    test('is an operation sent as a mutation', () => {
      expect(GraphqlOperation.mutation('CreateFolder', CREATE_FOLDER).text).toMatch(/^mutation CreateFolder\(/)
    })
  })

  describe('#bodyFor', () => {
    test('is a JSON array holding the operation alone, with its input as variables', () => {
      const operation = GraphqlOperation.query('Document', { field: 'document', arguments: { id: 'String!' }, returns: FolderNode })

      expect(JSON.parse(operation.bodyFor({ id: 'document-1' })))
        .toEqual([{ operationName: 'Document', variables: { id: 'document-1' }, query: operation.text }])
    })

    test('shapes the variables as the operation declares', () => {
      const operation = GraphqlOperation.mutation('CreateFolder', {
        ...CREATE_FOLDER,
        variables: ({ name, parentId }) => ({ input: { name, parentId } })
      })

      expect(JSON.parse(operation.bodyFor({ name: 'Books', parentId: 'root' }))[0].variables)
        .toEqual({ input: { name: 'Books', parentId: 'root' } })
    })
  })

  describe('#validateInput', () => {
    test('runs every rule in order, with the input and the context', async () => {
      const calls = []
      const operation = GraphqlOperation.mutation('CreateFolder', { ...CREATE_FOLDER, validations: [aRule('first', calls), aRule('second', calls)] })

      await operation.validateInput({ name: 'Books' }, { graphqlClient: 'client' })

      expect(calls).toEqual([
        { name: 'first', input: { name: 'Books' }, context: { graphqlClient: 'client' } },
        { name: 'second', input: { name: 'Books' }, context: { graphqlClient: 'client' } }
      ])
    })

    test('stops at the first rule that fails, with its error', async () => {
      const calls = []
      const operation = GraphqlOperation.mutation('CreateFolder', {
        ...CREATE_FOLDER,
        validations: [aRule('first', calls, { fails: true }), aRule('second', calls)]
      })

      await expect(operation.validateInput({}, {})).rejects.toThrow(WebApi.ArgumentError)
      expect(calls.map(({ name }) => name)).toEqual(['first'])
    })

    test('passes with no rules', async () => {
      await expect(GraphqlOperation.query('User', { field: 'user', returns: UserNode }).validateInput({}, {})).resolves.toBeUndefined()
    })
  })

  describe('#validateResult', () => {
    test('runs every result rule with the result and the input', () => {
      const calls = []
      const rule = { validate: (result, input) => calls.push({ result, input }) }
      const operation = GraphqlOperation.mutation('CreateFolder', { ...CREATE_FOLDER, resultValidations: [rule] })

      operation.validateResult({ id: 'folder-1' }, { name: 'Books' })

      expect(calls).toEqual([{ result: { id: 'folder-1' }, input: { name: 'Books' } }])
    })

    test('throws what a rule throws', () => {
      const rule = { validate: () => { throw new WebApi.ProtocolError('not the folder sent') } }
      const operation = GraphqlOperation.mutation('CreateFolder', { ...CREATE_FOLDER, resultValidations: [rule] })

      expect(() => operation.validateResult({}, {})).toThrow(WebApi.ProtocolError)
    })
  })

  describe('#isSignedOut', () => {
    test('is never true unless the operation says when', () => {
      expect(GraphqlOperation.mutation('CreateFolder', CREATE_FOLDER).isSignedOut({ createFolder: null })).toBe(false)
    })

    test('follows what the operation says', () => {
      const operation = GraphqlOperation.query('User', { field: 'user', returns: UserNode, signedOutWhen: (data) => data.user === null })

      expect(operation.isSignedOut({ user: null })).toBe(true)
      expect(operation.isSignedOut({ user: { sub: 'auth0|account-fixture' } })).toBe(false)
    })
  })
})
