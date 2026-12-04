import { OperationDefinition } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/operation_definition.js'
import { DocumentNode } from '../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/document_node.js'

const RULE = { validate () {} }

describe('OperationDefinition', () => {
  describe('constructor', () => {
    test('starts with no arguments, the input as variables, not nullable, never signed out and no rules', () => {
      const definition = new OperationDefinition()

      expect(definition).toMatchObject({ arguments: {}, nullable: false, validations: [], resultValidations: [] })
      expect(definition.variables({ id: 'd' })).toEqual({ id: 'd' })
      expect(definition.signedOutWhen({ user: null })).toBe(false)
    })
  })

  describe('#declareOperation', () => {
    test('keeps its kind and name', () => {
      const definition = new OperationDefinition()
      definition.declareOperation('mutation', 'CreateFolder')

      expect(definition).toMatchObject({ type: 'mutation', name: 'CreateFolder' })
    })
  })

  describe('#declareEndpoint', () => {
    test('keeps the endpoint and its arguments', () => {
      const definition = new OperationDefinition()
      definition.declareEndpoint('document', { id: 'String!' })

      expect(definition).toMatchObject({ endpoint: 'document', arguments: { id: 'String!' } })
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

      expect(definition).toMatchObject({ returns: DocumentNode, nullable: true })
    })
  })

  describe('#declareSignedOutWhen', () => {
    test('keeps when data means signed out', () => {
      const definition = new OperationDefinition()
      definition.declareSignedOutWhen((data) => data.user === null)

      expect(definition.signedOutWhen({ user: null })).toBe(true)
    })
  })

  describe('#declareValidation', () => {
    test('adds an input rule', () => {
      const definition = new OperationDefinition()
      definition.declareValidation(RULE)

      expect(definition.validations).toEqual([RULE])
    })
  })

  describe('#declareResultValidation', () => {
    test('adds a result rule', () => {
      const definition = new OperationDefinition()
      definition.declareResultValidation(RULE)

      expect(definition.resultValidations).toEqual([RULE])
    })
  })

  describe('#copy', () => {
    test('has the same declarations, and is added to without changing the original', () => {
      const definition = new OperationDefinition()
      definition.declareOperation('query', 'Document')
      definition.declareEndpoint('document', { id: 'String!' })
      definition.declareValidation(RULE)

      const copy = definition.copy()
      copy.declareValidation(RULE)
      copy.declareResultValidation(RULE)
      copy.arguments.extra = 'Int'

      expect(copy).toMatchObject({ type: 'query', name: 'Document', endpoint: 'document' })
      expect(copy.validations).toHaveLength(2)
      expect(definition.validations).toHaveLength(1)
      expect(definition.resultValidations).toEqual([])
      expect(definition.arguments).toEqual({ id: 'String!' })
    })
  })
})
