import { BaseDefinition, definitionDsl, extend, Validations, ValidationsDsl } from '../../../../src/lib/declarations/index.js'

class ValidationsDefinition extends BaseDefinition {
  validations = new Validations()

  copy (owner) {
    const copy = new ValidationsDefinition(owner)
    copy.validations = this.validations.copy()
    return copy
  }
}

class Base {
  static { extend(this, definitionDsl(ValidationsDefinition, ValidationsDsl)) }
}

const reported = subject => subject.constructor.definition.validations.errorsFor(subject).map(error => error.toObject())

describe('ValidationsDsl', () => {
  describe('.validates', () => {
    test('declares the validations, in order', () => {
      class Download extends Base {
        static { this.validates('nameHasNoSlash', 'isQueued') }
        name = 'a/b'
        nameHasNoSlash (errors) { if (this.name.includes('/')) errors.add('name', 'nameHasNoSlash') }
        isQueued (errors) { errors.add(null, 'isQueued') }
      }

      expect(reported(new Download())).toEqual([
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: null, rule: 'isQueued' }
      ])
    })
  })
})
