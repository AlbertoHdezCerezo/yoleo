import { StageDefinition } from '../../../src/lib/pipeline/definition.js'
import { DeclarationError } from '../../../src/lib/declarations/index.js'

class CheckStage {}
class StrictCheckStage {}

function checkDefinition () {
  const definition = new StageDefinition(CheckStage)
  definition.declareName('check')
  definition.declareLabel('Checking the document')
  definition.declareFailure('TOO_LARGE', { retryable: true })
  return definition
}

describe('StageDefinition', () => {
  describe('constructor', () => {
    test('starts with no name, no label, no failure reasons, and neither pausable nor cancellable', () => {
      const definition = new StageDefinition(CheckStage)

      expect(definition.name).toBeNull()
      expect(definition.label).toBeNull()
      expect(definition.pausable).toBe(false)
      expect(definition.cancellable).toBe(false)
      expect(() => definition.retryable('TOO_LARGE')).toThrow(DeclarationError)
    })
  })

  describe('#copy', () => {
    test('copies the name, the label and the failure reasons', () => {
      const copy = checkDefinition().copy(StrictCheckStage)

      expect(copy.name).toBe('check')
      expect(copy.label).toBe('Checking the document')
      expect(copy.retryable('TOO_LARGE')).toBe(true)
      expect(copy.transient('TOO_LARGE')).toBe(false)
    })

    test('copies whether it is pausable and cancellable', () => {
      const definition = checkDefinition()
      definition.declarePausable()
      definition.declareCancellable()

      const copy = definition.copy(StrictCheckStage)

      expect(copy).toMatchObject({ pausable: true, cancellable: true })
    })

    test('leaves the original unchanged when the copy is added to', () => {
      const definition = checkDefinition()
      const copy = definition.copy(StrictCheckStage)

      copy.declareLabel('Checking the document again')
      copy.declareFailure('TOO_LARGE', { retryable: false })
      copy.declareFailure('UNSUPPORTED_FORMAT', { retryable: false })

      expect(definition.label).toBe('Checking the document')
      expect(definition.retryable('TOO_LARGE')).toBe(true)
      expect(() => definition.retryable('UNSUPPORTED_FORMAT')).toThrow(DeclarationError)
    })
  })

  describe('#name', () => {
    test('is the declared name', () => {
      expect(checkDefinition().name).toBe('check')
    })
  })

  describe('#label', () => {
    test('is the declared label', () => {
      expect(checkDefinition().label).toBe('Checking the document')
    })
  })

  describe('#pausable', () => {
    test('is true once declared', () => {
      const definition = checkDefinition()
      definition.declarePausable()

      expect(definition.pausable).toBe(true)
      expect(definition.cancellable).toBe(false)
    })
  })

  describe('#cancellable', () => {
    test('is true once declared', () => {
      const definition = checkDefinition()
      definition.declareCancellable()

      expect(definition.cancellable).toBe(true)
      expect(definition.pausable).toBe(false)
    })
  })

  describe('#retryable', () => {
    test('says whether a retry may help for each declared reason', () => {
      const definition = checkDefinition()
      definition.declareFailure('UNSUPPORTED_FORMAT', { retryable: false })

      expect(definition.retryable('TOO_LARGE')).toBe(true)
      expect(definition.retryable('UNSUPPORTED_FORMAT')).toBe(false)
    })

    test('answers with the last declaration of a reason', () => {
      const definition = checkDefinition()
      definition.declareFailure('TOO_LARGE', { retryable: false })

      expect(definition.retryable('TOO_LARGE')).toBe(false)
    })

    test('refuses a reason that was not declared', () => {
      expect(() => checkDefinition().retryable('SITE_UNREACHABLE')).toThrow(DeclarationError)
    })
  })

  describe('#transient', () => {
    test('says whether each declared reason is transient, false unless declared so', () => {
      const definition = checkDefinition()
      definition.declareFailure('STORAGE_BUSY', { retryable: true, transient: true })

      expect(definition.transient('STORAGE_BUSY')).toBe(true)
      expect(definition.transient('TOO_LARGE')).toBe(false)
    })

    test('answers with the last declaration of a reason', () => {
      const definition = checkDefinition()
      definition.declareFailure('TOO_LARGE', { retryable: true, transient: true })

      expect(definition.transient('TOO_LARGE')).toBe(true)
    })

    test('refuses a reason that was not declared', () => {
      expect(() => checkDefinition().transient('SITE_UNREACHABLE')).toThrow(DeclarationError)
    })
  })

  describe('#validate', () => {
    test('accepts a definition that follows every rule', () => {
      expect(() => checkDefinition().validate()).not.toThrow()
    })

    test('refuses a definition without a name', () => {
      const definition = new StageDefinition(CheckStage)

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test.each(['too_large', 'TooLarge', 'TOO LARGE', '_TOO_LARGE', 'TOO__LARGE', '1_TOO_LARGE'])(
      'refuses the failure reason %p, not in capitals',
      (reason) => {
        const definition = checkDefinition()
        definition.declareFailure(reason, { retryable: true })

        expect(() => definition.validate()).toThrow(DeclarationError)
      }
    )

    test('refuses a transient failure reason that is not retryable', () => {
      const definition = checkDefinition()
      definition.declareFailure('STORAGE_BUSY', { retryable: false, transient: true })

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('refuses the reserved failure reason INTERNAL', () => {
      const definition = checkDefinition()
      definition.declareFailure('INTERNAL', { retryable: false })

      expect(() => definition.validate()).toThrow(DeclarationError)
    })

    test('names the stage in the error', () => {
      expect(() => new StageDefinition(CheckStage).validate()).toThrow(expect.objectContaining({ owner: 'CheckStage' }))
    })
  })
})
