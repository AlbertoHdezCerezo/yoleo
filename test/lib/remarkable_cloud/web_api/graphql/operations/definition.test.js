import { OperationDefinition } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/definition.js'
import { DocumentNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'

describe('OperationDefinition', () => {
  describe('constructor', () => {
    test('starts with no arguments, the input as variables, not nullable, not a union and never signed out', () => {
      const definition = new OperationDefinition()

      expect(definition.arguments).toEqual({})
      expect(definition.variables({ id: 'd' })).toEqual({ id: 'd' })
      expect(definition.nullable).toBe(false)
      expect(definition.union).toBe(false)
      expect(definition.signedOutWhen({ user: null })).toBe(false)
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
      expect(definition.union).toBe(false)
    })

    test('keeps a list answered through a union', () => {
      const definition = new OperationDefinition()
      definition.declareReturns([DocumentNode], { union: true })

      expect(definition.returns).toEqual([DocumentNode])
      expect(definition.union).toBe(true)
    })
  })

  describe('#declareSignedOutWhen', () => {
    test('keeps when data means signed out', () => {
      const definition = new OperationDefinition()
      definition.declareSignedOutWhen((data) => data.user === null)

      expect(definition.signedOutWhen({ user: null })).toBe(true)
    })
  })

  describe('#copy', () => {
    test('has the same declarations, and is added to without changing the original', () => {
      const definition = new OperationDefinition()
      definition.declareOperation('query', 'Document')
      definition.declareEndpoint('document', { id: 'String!' })
      definition.declareReturns(DocumentNode, { nullable: true, union: true })

      const copy = definition.copy()
      copy.declareEndpoint('document', { id: 'String!', extra: 'Int' })

      expect(copy).toMatchObject({ type: 'query', name: 'Document', endpoint: 'document', returns: DocumentNode, nullable: true, union: true })
      expect(copy.arguments).toEqual({ id: 'String!', extra: 'Int' })
      expect(definition.arguments).toEqual({ id: 'String!' })
    })

    test('belongs to the subclass it is copied for', () => {
      class DocumentOperation {}

      expect(new OperationDefinition().copy(DocumentOperation).owner).toBe(DocumentOperation)
    })
  })
})
