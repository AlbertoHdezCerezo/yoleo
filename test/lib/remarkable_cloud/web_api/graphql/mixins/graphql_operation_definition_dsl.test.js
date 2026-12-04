import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperationDefinitionDsl } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/mixins/graphql_operation_definition_dsl.js'
import { OperationDefinition } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_definition.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { OperationsRegistry } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations_registry.js'
import { webApiClients, webCloudStub } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

// A class with the mixin attached, as GraphqlOperation attaches it.
class DeclaringOperation {
  static {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(GraphqlOperationDefinitionDsl))
  }
}

class CreateFolder extends DeclaringOperation {
  static {
    this.mutation('CreateFolder')
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })
    this.variables(({ name, parentId }) => ({ input: { name, parentId } }))
    this.returns(FolderNode)
    this.validatesPresenceOf('name')
    this.validatesExistingFolder('parentId')
    this.validatesResultMatches('name', 'parentId')
  }
}

class User extends DeclaringOperation {
  static {
    this.query('User')
    this.endpoint('user')
    this.returns(UserNode, { nullable: true })
    this.signedOutWhen((data) => data.user === null)
  }
}

class CreateNamedFolder extends CreateFolder {
  static {
    this.validatesPresenceOf('parentId')
  }
}

// What the input rules of `Operation` make of `input`, with a client answering from `library`.
const validating = (Operation, input, library = []) => Operation.definition.validations.reduce(async (previous, rule) => {
  await previous
  await rule.validate(input, { graphqlClient: webApiClients({ fetch: webCloudStub({ library }).fetch }).graphqlClient, operations: OperationsRegistry })
}, undefined)

describe('GraphqlOperationDefinitionDsl', () => {
  describe('.definition', () => {
    test('is the class\'s own definition, the same on every read', () => {
      expect(CreateFolder.definition).toBeInstanceOf(OperationDefinition)
      expect(CreateFolder.definition).toBe(CreateFolder.definition)
    })

    test('starts a subclass from its parent\'s, which it adds to without changing', () => {
      expect(CreateNamedFolder.definition).toMatchObject({ type: 'mutation', name: 'CreateFolder', endpoint: 'createFolder' })
      expect(CreateNamedFolder.definition.validations).toHaveLength(3)
      expect(CreateFolder.definition.validations).toHaveLength(2)
    })
  })

  describe('.query', () => {
    test('declares a query and its name', () => {
      expect(User.definition).toMatchObject({ type: 'query', name: 'User' })
    })
  })

  describe('.mutation', () => {
    test('declares a mutation and its name', () => {
      expect(CreateFolder.definition).toMatchObject({ type: 'mutation', name: 'CreateFolder' })
    })
  })

  describe('.endpoint', () => {
    test('declares the endpoint and its arguments', () => {
      expect(CreateFolder.definition).toMatchObject({ endpoint: 'createFolder', arguments: { input: 'CreateFolderInput!' } })
    })

    test('declares no arguments unless given', () => {
      expect(User.definition.arguments).toEqual({})
    })
  })

  describe('.variables', () => {
    test('declares how the input becomes variables', () => {
      expect(CreateFolder.definition.variables({ name: 'Books', parentId: 'root' })).toEqual({ input: { name: 'Books', parentId: 'root' } })
    })
  })

  describe('.returns', () => {
    test('declares the node it returns, not nullable unless told', () => {
      expect(CreateFolder.definition).toMatchObject({ returns: FolderNode, nullable: false })
      expect(User.definition).toMatchObject({ returns: UserNode, nullable: true })
    })
  })

  describe('.signedOutWhen', () => {
    test('declares when data means signed out', () => {
      expect(User.definition.signedOutWhen({ user: null })).toBe(true)
    })
  })

  describe('.validatesPresenceOf', () => {
    test('declares that the value must not be empty', async () => {
      await expect(validating(CreateFolder, { name: '', parentId: 'root' })).rejects.toThrow(WebApi.ArgumentError)
    })
  })

  describe('.validatesExistingFolder', () => {
    test('declares that the value must be the top level or a folder outside the trash', async () => {
      await expect(validating(CreateFolder, { name: 'Books', parentId: 'root' })).resolves.toBeUndefined()
      await expect(validating(CreateFolder, { name: 'Books', parentId: 'missing' })).rejects.toThrow(WebApi.ArgumentError)
    })
  })

  describe('.validatesResultMatches', () => {
    test('declares that the result must hold the values sent', () => {
      const [rule] = CreateFolder.definition.resultValidations

      expect(() => rule.validate({ name: 'Other', parentId: 'root' }, { name: 'Books', parentId: 'root' })).toThrow(WebApi.ProtocolError)
    })
  })
})
