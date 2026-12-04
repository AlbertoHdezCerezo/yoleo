import { GraphqlOperationDefinitionDsl } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/mixins/graphql_operation_definition_dsl.js'
import { OperationDefinition } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_definition.js'
import { DocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'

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

class CompleteUpload extends DeclaringOperation {
  static {
    this.mutation('CompleteUpload')
    this.endpoint('completeUpload', { input: 'CompleteUploadInput!' })
    this.returns(String)
  }
}

class RenameFile extends DeclaringOperation {
  static {
    this.mutation('RenameFile')
    this.endpoint('updateFiles', { ids: '[String!]!', input: 'UpdateFileInput!' })
    this.returns([DocumentNode], { union: true })
  }
}

class DeleteFilesRecursively extends DeclaringOperation {
  static {
    this.mutation('DeleteFilesRecursively')
    this.endpoint('deleteFilesRecursively', { ids: '[String!]!' })
    this.returns(Number)
  }
}

class CreateFolderOrNothing extends CreateFolder {
  static {
    this.returns(FolderNode, { nullable: true })
  }
}

describe('GraphqlOperationDefinitionDsl', () => {
  describe('.definition', () => {
    test('is the class\'s own definition, the same on every read', () => {
      expect(CreateFolder.definition).toBeInstanceOf(OperationDefinition)
      expect(CreateFolder.definition).toBe(CreateFolder.definition)
    })

    test('starts a subclass from its parent\'s, which it adds to without changing', () => {
      expect(CreateFolderOrNothing.definition).toMatchObject({ type: 'mutation', name: 'CreateFolder', endpoint: 'createFolder', nullable: true })
      expect(CreateFolder.definition.nullable).toBe(false)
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

    test('declares a plain value it returns', () => {
      expect(CompleteUpload.definition).toMatchObject({ returns: String, nullable: false })
      expect(DeleteFilesRecursively.definition).toMatchObject({ returns: Number, nullable: false })
    })

    test('declares a list it returns, answered through a union, not a union unless told', () => {
      expect(RenameFile.definition).toMatchObject({ returns: [DocumentNode], union: true })
      expect(CreateFolder.definition.union).toBe(false)
    })
  })

  describe('.signedOutWhen', () => {
    test('declares when data means signed out', () => {
      expect(User.definition.signedOutWhen({ user: null })).toBe(true)
    })
  })
})
