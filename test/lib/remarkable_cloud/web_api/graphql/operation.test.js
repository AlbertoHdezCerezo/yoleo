import { WebApi } from '../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { GraphqlOperation } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation.js'
import { FolderNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { UserNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { RunContext } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/run_context.js'
import {
  AFTER_OPERATION_ENDS,
  BaseValidator,
  BEFORE_OPERATION_STARTS
} from '../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/base_validator.js'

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

// A validator that records the contexts it gets in `calls`, and fails when `fails`.
class RecordingValidator extends BaseValidator {
  constructor (name, calls, { fails = false } = {}) {
    super()
    Object.assign(this, { name, calls, fails })
  }

  validate (context) {
    this.calls.push({ name: this.name, context })
    if (this.fails) return `${this.name} failed`
  }
}

// The same, running after the operation ends.
class AfterRecordingValidator extends RecordingValidator {
  static on = AFTER_OPERATION_ENDS
}

// CreateFolder, with these validators.
const createFolderValidatedBy = (...validators) => class extends CreateFolder {
  static {
    validators.forEach((validator) => this.definition.declareValidator(validator))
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

  describe('.validate', () => {
    const context = new RunContext({ input: { name: 'Books' }, graphqlClient: null, operations: null })

    test('runs the validators of that moment only, in order, with the run\'s context', async () => {
      const calls = []
      const operation = createFolderValidatedBy(
        new RecordingValidator('first', calls),
        new AfterRecordingValidator('after', calls),
        new RecordingValidator('second', calls)
      )

      await operation.validate(BEFORE_OPERATION_STARTS, context)

      expect(calls).toEqual([{ name: 'first', context }, { name: 'second', context }])
    })

    test('stops at the first validator that finds something wrong', async () => {
      const calls = []
      const operation = createFolderValidatedBy(new RecordingValidator('first', calls, { fails: true }), new RecordingValidator('second', calls))

      await operation.validate(BEFORE_OPERATION_STARTS, context).catch(() => {})

      expect(calls.map(({ name }) => name)).toEqual(['first'])
    })

    test('fails with an ArgumentError before the operation starts, naming the operation', async () => {
      const operation = createFolderValidatedBy(new RecordingValidator('first', [], { fails: true }))

      await expect(operation.validate(BEFORE_OPERATION_STARTS, context)).rejects.toThrow(WebApi.ArgumentError)
      await expect(operation.validate(BEFORE_OPERATION_STARTS, context)).rejects.toThrow(/^graphql CreateFolder: /)
    })

    test('fails with a ProtocolError after the operation ends', async () => {
      const operation = createFolderValidatedBy(new AfterRecordingValidator('after', [], { fails: true }))

      await expect(operation.validate(AFTER_OPERATION_ENDS, context.withResult({}))).rejects.toThrow(WebApi.ProtocolError)
    })

    test('passes when no validator finds anything wrong, or there is none', async () => {
      await expect(createFolderValidatedBy(new RecordingValidator('first', [])).validate(BEFORE_OPERATION_STARTS, context)).resolves.toBeUndefined()
      await expect(User.validate(AFTER_OPERATION_ENDS, context)).resolves.toBeUndefined()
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
