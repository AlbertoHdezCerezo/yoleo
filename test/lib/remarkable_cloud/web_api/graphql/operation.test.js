import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'

class CreateFolder extends GraphqlOperation {
  static {
    this.mutation('CreateFolder')
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })
    this.variables(({ name, parentId }) => ({ input: { name, parentId } }))
    this.returns(FolderNode)
  }
}

class User extends GraphqlOperation {
  static {
    this.query('User')
    this.endpoint('user')
    this.returns(UserNode)
    this.signedOutWhen((data) => data.user === null)
  }
}

// A rule that records its calls in `calls`, and fails when `fails`.
const aRule = (name, calls, { fails = false } = {}) => ({
  async validate (input, context) {
    calls.push({ name, input, context })
    if (fails) throw new WebApi.ArgumentError(`${name} failed`)
  }
})

// CreateFolder, with these input and result rules.
const createFolderValidating = ({ validations = [], resultValidations = [] }) => class extends CreateFolder {
  static {
    validations.forEach((rule) => this.definition.declareValidation(rule))
    resultValidations.forEach((rule) => this.definition.declareResultValidation(rule))
  }
}

describe('GraphqlOperation', () => {
  describe('.operationName', () => {
    test('is the declared name, not the class name', () => {
      expect(class Anything extends CreateFolder {}.operationName).toBe('CreateFolder')
    })
  })

  describe('.text', () => {
    test('is generated from the declaration', () => {
      expect(User.text).toBe('query User { user { __typename sub email } }')
      expect(CreateFolder.text)
        .toBe('mutation CreateFolder($input: CreateFolderInput!) { createFolder(input: $input) { __typename id name parentId } }')
    })
  })

  describe('.bodyFor', () => {
    test('is a JSON array holding the operation alone, with its variables shaped as declared', () => {
      expect(JSON.parse(CreateFolder.bodyFor({ name: 'Books', parentId: 'root' }))).toEqual([{
        operationName: 'CreateFolder',
        variables: { input: { name: 'Books', parentId: 'root' } },
        query: CreateFolder.text
      }])
    })

    test('sends the input as is unless told otherwise', () => {
      expect(JSON.parse(User.bodyFor({}))[0].variables).toEqual({})
    })
  })

  describe('.validateInput', () => {
    test('runs every rule in order, with the input and the context', async () => {
      const calls = []
      const operation = createFolderValidating({ validations: [aRule('first', calls), aRule('second', calls)] })

      await operation.validateInput({ name: 'Books' }, { graphqlClient: 'client' })

      expect(calls).toEqual([
        { name: 'first', input: { name: 'Books' }, context: { graphqlClient: 'client' } },
        { name: 'second', input: { name: 'Books' }, context: { graphqlClient: 'client' } }
      ])
    })

    test('stops at the first rule that fails, with its error', async () => {
      const calls = []
      const operation = createFolderValidating({ validations: [aRule('first', calls, { fails: true }), aRule('second', calls)] })

      await expect(operation.validateInput({}, {})).rejects.toThrow(WebApi.ArgumentError)
      expect(calls.map(({ name }) => name)).toEqual(['first'])
    })

    test('passes with no rules', async () => {
      await expect(User.validateInput({}, {})).resolves.toBeUndefined()
    })
  })

  describe('.validateResult', () => {
    test('runs every result rule with the result and the input', () => {
      const calls = []
      const operation = createFolderValidating({ resultValidations: [{ validate: (result, input) => calls.push({ result, input }) }] })

      operation.validateResult({ id: 'folder-1' }, { name: 'Books' })

      expect(calls).toEqual([{ result: { id: 'folder-1' }, input: { name: 'Books' } }])
    })

    test('throws what a rule throws', () => {
      const operation = createFolderValidating({ resultValidations: [{ validate: () => { throw new WebApi.ProtocolError('not the folder sent') } }] })

      expect(() => operation.validateResult({}, {})).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.isSignedOut', () => {
    test('is never true unless the operation says when', () => {
      expect(CreateFolder.isSignedOut({ createFolder: null })).toBe(false)
    })

    test('follows what the operation says', () => {
      expect(User.isSignedOut({ user: null })).toBe(true)
      expect(User.isSignedOut({ user: { sub: 'auth0|account-fixture' } })).toBe(false)
    })
  })
})
