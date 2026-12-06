import { BaseDefinition, definitionDsl, extend, Fields, ValidationRules, ValidationsDsl } from '../../../../src/lib/declarations/index.js'

class RulesDefinition extends BaseDefinition {
  validationRules = new ValidationRules()

  copy (owner) {
    const copy = new RulesDefinition(owner)
    copy.validationRules = this.validationRules.copy()
    return copy
  }
}

class Base {
  static { extend(this, definitionDsl(RulesDefinition, ValidationsDsl)) }
}

const brokenRules = subject =>
  subject.constructor.definition.validationRules
    .errorsFor(subject, { fields: new Fields(), owner: subject.constructor.name })
    .map(({ field, rule }) => ({ field, rule }))

describe('ValidationsDsl', () => {
  describe('.validates', () => {
    test('declares the rules, pointing their errors at the field', () => {
      class Download extends Base {
        static { this.validates('nameHasNoSlash', 'nameIsShort', { field: 'name' }) }
        name = 'a/very-long-name'
        nameHasNoSlash () { return !this.name.includes('/') }
        nameIsShort () { return this.name.length < 8 }
      }

      expect(brokenRules(new Download())).toEqual([
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: 'name', rule: 'nameIsShort' }
      ])
    })

    test('declares rules about the whole instance without a field', () => {
      class Download extends Base {
        static { this.validates('isQueued') }
        isQueued () { return false }
      }

      expect(brokenRules(new Download())).toEqual([{ field: null, rule: 'isQueued' }])
    })
  })
})
