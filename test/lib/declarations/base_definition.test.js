import { BaseDefinition, DeclarationError } from '../../../src/lib/declarations/index.js'

class CheckStage {}

class NamedDefinition extends BaseDefinition {
  name = null
  checks = 0

  validateDeclarations () {
    this.checks += 1
    if (!this.name) this.raiseDslDeclarationErrorWith('has no name')
  }
}

describe('BaseDefinition', () => {
  describe('#owner', () => {
    test('is the class the definition belongs to', () => {
      expect(new BaseDefinition(CheckStage).owner).toBe(CheckStage)
    })
  })

  describe('#ownerName', () => {
    test("is the owner's class name", () => {
      expect(new BaseDefinition(CheckStage).ownerName).toBe('CheckStage')
    })
  })

  describe('#validate', () => {
    test('passes when the declarations break no rule', () => {
      expect(() => new BaseDefinition(CheckStage).validate()).not.toThrow()
    })

    test('raises what validateDeclarations raises', () => {
      expect(() => new NamedDefinition(CheckStage).validate()).toThrow(DeclarationError)
    })

    test('checks only until a check passes', () => {
      const definition = new NamedDefinition(CheckStage)
      expect(() => definition.validate()).toThrow(DeclarationError)

      definition.name = 'check'
      definition.validate()
      definition.validate()

      expect(definition.checks).toBe(2)
    })
  })

  describe('#validateDeclarations', () => {
    test('checks nothing by default', () => {
      expect(() => new BaseDefinition(CheckStage).validateDeclarations()).not.toThrow()
    })
  })

  describe('#raiseDslDeclarationErrorWith', () => {
    test('raises a DeclarationError naming the owner', () => {
      expect(() => new BaseDefinition(CheckStage).raiseDslDeclarationErrorWith('has no name'))
        .toThrow(expect.objectContaining({ name: 'DeclarationError', owner: 'CheckStage' }))
    })

    test('names the owner by the name a definition gives it', () => {
      class IdentifiedDefinition extends BaseDefinition {
        get ownerName () { return 'yo-common--button' }
      }

      expect(() => new IdentifiedDefinition(CheckStage).raiseDslDeclarationErrorWith('has a bad tag'))
        .toThrow(expect.objectContaining({ owner: 'yo-common--button' }))
    })

    test('keeps the error that revealed it as the cause', () => {
      const cause = new Error('bad name')

      expect(() => new BaseDefinition(CheckStage).raiseDslDeclarationErrorWith('has a bad name', { cause }))
        .toThrow(expect.objectContaining({ cause }))
    })
  })
})
