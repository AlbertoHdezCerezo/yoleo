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
