import { OperationDefinition } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_definition.js'
import { DocumentNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'
import { PresenceValidator } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/validators/presence_validator.js'

const VALIDATOR = new PresenceValidator('name')

describe('OperationDefinition', () => {
  describe('constructor', () => {
    test('starts with no arguments, the input as variables, not nullable, never signed out and no validators', () => {
      const definition = new OperationDefinition()

      expect(definition.arguments).toEqual({})
      expect(definition.variables({ id: 'd' })).toEqual({ id: 'd' })
      expect(definition.nullable).toBe(false)
      expect(definition.signedOutWhen({ user: null })).toBe(false)
      expect(definition.validators).toEqual([])
    })
  })

  describe('#declareOperation', () => {
    test('keeps its kind and name', () => {
      const definition = new OperationDefinition()
      definition.declareOperation('mutation', 'CreateFolder')

      expect(definition.type).toBe('mutation')
      expect(definition.name).toBe('CreateFolder')
    })
  })

  describe('#declareEndpoint', () => {
    test('keeps the endpoint and its arguments', () => {
      const definition = new OperationDefinition()
      definition.declareEndpoint('document', { id: 'String!' })

      expect(definition.endpoint).toBe('document')
      expect(definition.arguments).toEqual({ id: 'String!' })
    })
  })

  describe('#declareVariables', () => {
    test('keeps how the input becomes variables', () => {
      const definition = new OperationDefinition()
      definition.declareVariables((input) => ({ input }))

      expect(definition.variables({ name: 'Books' })).toEqual({ input: { name: 'Books' } })
    })
  })

  describe('#declareReturns', () => {
    test('keeps the node, and whether null is a valid answer', () => {
      const definition = new OperationDefinition()
      definition.declareReturns(DocumentNode, { nullable: true })

      expect(definition.returns).toBe(DocumentNode)
      expect(definition.nullable).toBe(true)
    })
  })

  describe('#declareSignedOutWhen', () => {
    test('keeps when data means signed out', () => {
      const definition = new OperationDefinition()
      definition.declareSignedOutWhen((data) => data.user === null)

      expect(definition.signedOutWhen({ user: null })).toBe(true)
    })
  })

  describe('#declareValidator', () => {
    test('adds a validator, in order', () => {
      const definition = new OperationDefinition()
      const other = new PresenceValidator('parentId')
      definition.declareValidator(VALIDATOR)
      definition.declareValidator(other)

      expect(definition.validators).toEqual([VALIDATOR, other])
    })
  })

  describe('#validators', () => {
    test('cannot be changed from outside', () => {
      const definition = new OperationDefinition()
      definition.validators.push(VALIDATOR)

      expect(definition.validators).toEqual([])
    })
  })

  describe('#copy', () => {
    test('has the same declarations, and is added to without changing the original', () => {
      const definition = new OperationDefinition()
      definition.declareOperation('query', 'Document')
      definition.declareEndpoint('document', { id: 'String!' })
      definition.declareReturns(DocumentNode, { nullable: true })
      definition.declareValidator(VALIDATOR)

      const copy = definition.copy()
      copy.declareValidator(VALIDATOR)

      expect(copy).toMatchObject({ type: 'query', name: 'Document', endpoint: 'document', returns: DocumentNode, nullable: true })
      expect(copy.arguments).toEqual({ id: 'String!' })
      expect(copy.validators).toHaveLength(2)
      expect(definition.validators).toHaveLength(1)
    })
  })
})
