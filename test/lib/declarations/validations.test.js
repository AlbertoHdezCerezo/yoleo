import { BaseDefinition, DeclarationError, ValidationError, Validations } from '../../../src/lib/declarations/index.js'

class Download {
  get errors () { throw new Error('read on the prototype') }
  nameHasNoSlash (errors) { if (this.name.includes('/')) errors.add('name', 'nameHasNoSlash') }
  succeededHasAttempts (errors) { if (this.status === 'succeeded' && this.attempts.length === 0) errors.add(null, 'succeededHasAttempts') }
  async nameIsFree (errors) { if (await Promise.resolve(this.name === 'taken.pdf')) errors.add('name', 'nameIsFree') }
}

const download = values => Object.assign(new Download(), { name: 'a.pdf', status: 'queued', attempts: [], ...values })
const plain = errors => errors.map(error => error.toObject())

describe('Validations', () => {
  let validations

  beforeEach(() => {
    validations = new Validations()
  })

  describe('#declare', () => {
    test('records the validations in declared order', () => {
      validations.declare(['succeededHasAttempts'])
      validations.declare(['nameHasNoSlash'])

      expect(plain(validations.errorsFor(download({ name: 'a/b', status: 'succeeded' })))).toEqual([
        { field: null, rule: 'succeededHasAttempts' },
        { field: 'name', rule: 'nameHasNoSlash' }
      ])
    })
  })

  describe('#copy', () => {
    test('starts with every validation of the original', () => {
      validations.declare(['nameHasNoSlash'])

      expect(validations.copy().errorsFor(download({ name: 'a/b' }))).toHaveLength(1)
    })

    test('adds to the copy without changing the original', () => {
      validations.copy().declare(['nameHasNoSlash'])

      expect(validations.errorsFor(download({ name: 'a/b' }))).toEqual([])
    })
  })

  describe('#validateDeclarations', () => {
    test('passes when each validation is an instance method of the owner, its own or inherited', () => {
      validations.declare(['nameHasNoSlash', 'succeededHasAttempts'])

      expect(() => validations.validateDeclarations(new BaseDefinition(class Book extends Download {}))).not.toThrow()
    })

    test('refuses a validation with no method of its name, naming the owner', () => {
      validations.declare(['nameIsShort'])

      expect(() => validations.validateDeclarations(new BaseDefinition(Download))).toThrow(expect.objectContaining({
        constructor: DeclarationError,
        owner: 'Download'
      }))
    })

    test('refuses a validation naming a getter, without reading it', () => {
      validations.declare(['errors'])

      expect(() => validations.validateDeclarations(new BaseDefinition(Download))).toThrow(DeclarationError)
    })
  })

  describe('#errorsFor', () => {
    test('is empty when no validation reports anything', () => {
      validations.declare(['nameHasNoSlash'])

      expect(validations.errorsFor(download())).toEqual([])
    })

    test('is the ValidationErrors the validations reported', () => {
      validations.declare(['nameHasNoSlash'])
      const [error] = validations.errorsFor(download({ name: 'a/b' }))

      expect(error).toBeInstanceOf(ValidationError)
      expect(error.toObject()).toEqual({ field: 'name', rule: 'nameHasNoSlash' })
    })

    test('does not await an async validation', () => {
      validations.declare(['nameIsFree'])

      expect(validations.errorsFor(download({ name: 'taken.pdf' }))).toEqual([])
    })
  })

  describe('#awaitErrorsFor', () => {
    test('is empty when no validation reports anything', async () => {
      validations.declare(['nameIsFree', 'nameHasNoSlash'])

      expect(await validations.awaitErrorsFor(download())).toEqual([])
    })

    test('awaits an async validation, keeping the declared order', async () => {
      validations.declare(['nameIsFree', 'succeededHasAttempts'])

      expect(plain(await validations.awaitErrorsFor(download({ name: 'taken.pdf', status: 'succeeded' })))).toEqual([
        { field: 'name', rule: 'nameIsFree' },
        { field: null, rule: 'succeededHasAttempts' }
      ])
    })
  })
})
