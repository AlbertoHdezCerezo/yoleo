import { GraphqlOperationDefinitionDsl } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/mixins/graphql_operation_definition_dsl.js'
import { OperationDefinition } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_definition.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { ExistingFolderValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/existing_folder_validator.js'
import { PresenceValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/presence_validator.js'
import { ResultMatchesValidator } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/result_matches_validator.js'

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

// The validators `Operation` declared, as the classes they are, with their options.
const declared = (Operation) => Operation.definition.validators.map((validator) => [validator.constructor, { ...validator }])

describe('GraphqlOperationDefinitionDsl', () => {
  describe('.definition', () => {
    test('is the class\'s own definition, the same on every read', () => {
      expect(CreateFolder.definition).toBeInstanceOf(OperationDefinition)
      expect(CreateFolder.definition).toBe(CreateFolder.definition)
    })

    test('starts a subclass from its parent\'s, which it adds to without changing', () => {
      expect(CreateNamedFolder.definition).toMatchObject({ type: 'mutation', name: 'CreateFolder', endpoint: 'createFolder' })
      expect(CreateNamedFolder.definition.validators).toHaveLength(4)
      expect(CreateFolder.definition.validators).toHaveLength(3)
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
    test('declares a PresenceValidator for the value', () => {
      expect(declared(CreateFolder)[0]).toEqual([PresenceValidator, { key: 'name' }])
    })
  })

  describe('.validatesExistingFolder', () => {
    test('declares an ExistingFolderValidator for the value', () => {
      expect(declared(CreateFolder)[1]).toEqual([ExistingFolderValidator, { key: 'parentId' }])
    })
  })

  describe('.validatesResultMatches', () => {
    test('declares a ResultMatchesValidator for the values', () => {
      expect(declared(CreateFolder)[2]).toEqual([ResultMatchesValidator, { keys: ['name', 'parentId'] }])
    })
  })
})
