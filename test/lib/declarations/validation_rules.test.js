import { BaseDefinition, DeclarationError, Field, Fields, ValidationError, ValidationRules } from '../../../src/lib/declarations/index.js'

class Download {
  get errors () { throw new Error('read on the prototype') }
  nameHasNoSlash () { return !this.name.includes('/') }
  succeededHasAttempts () { return this.status !== 'succeeded' || this.attempts.length > 0 }
  async nameIsFree () { return this.name !== 'taken.pdf' }
}

const download = values => Object.assign(new Download(), { attempts: [], ...values })
const brokenRules = errors => errors.map(({ field, rule }) => ({ field, rule }))

describe('ValidationRules', () => {
  let rules
  let fields

  beforeEach(() => {
    rules = new ValidationRules()
    fields = new Fields()
    fields.declare(new Field('link', String, { required: true }))
    fields.declare(new Field('name', String, { required: true }))
    fields.declare(new Field('status', String, { in: ['queued', 'succeeded'], default: 'queued' }))
    fields.declare(new Field('size', Number))
  })

  const errorsFor = subject => rules.errorsFor(subject, { fields, owner: 'Download' })
  const awaitErrorsFor = subject => rules.awaitErrorsFor(subject, { fields, owner: 'Download' })
  const values = { link: 'https://example.com/a.pdf', name: 'a.pdf', status: 'queued' }

  describe('#declare', () => {
    test('records the rules in declared order, pointing at a field or at the whole instance', () => {
      rules.declare(['nameHasNoSlash'], { field: 'name' })
      rules.declare(['succeededHasAttempts'])

      expect(brokenRules(errorsFor(download({ ...values, name: 'a/b', status: 'succeeded' })))).toEqual([
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: null, rule: 'succeededHasAttempts' }
      ])
    })
  })

  describe('#copy', () => {
    test('starts with every rule of the original', () => {
      rules.declare(['nameHasNoSlash'], { field: 'name' })

      expect(rules.copy().errorsFor(download({ ...values, name: 'a/b' }), { fields, owner: 'Download' })).toHaveLength(1)
    })

    test('adds to the copy without changing the original', () => {
      rules.copy().declare(['nameHasNoSlash'], { field: 'name' })

      expect(errorsFor(download({ ...values, name: 'a/b' }))).toEqual([])
    })
  })

  describe('#validateDeclarations', () => {
    test('passes when each rule is an instance method of the owner, its own or inherited', () => {
      rules.declare(['nameHasNoSlash', 'succeededHasAttempts'])

      expect(() => rules.validateDeclarations(new BaseDefinition(class Book extends Download {}))).not.toThrow()
    })

    test('refuses a rule with no method of its name, naming the owner', () => {
      rules.declare(['nameIsShort'])

      expect(() => rules.validateDeclarations(new BaseDefinition(Download))).toThrow(expect.objectContaining({
        constructor: DeclarationError,
        owner: 'Download'
      }))
    })

    test('refuses a rule naming a getter, without reading it', () => {
      rules.declare(['errors'])

      expect(() => rules.validateDeclarations(new BaseDefinition(Download))).toThrow(DeclarationError)
    })
  })

  describe('#errorsFor', () => {
    test('is empty when no rule is broken', () => {
      rules.declare(['nameHasNoSlash'], { field: 'name' })

      expect(errorsFor(download(values))).toEqual([])
    })

    test('is a ValidationError per rule broken, naming the owner', () => {
      const [error] = errorsFor(download({ ...values, status: 'paused' }))

      expect(error).toBeInstanceOf(ValidationError)
      expect(error.toObject()).toEqual({ owner: 'Download', field: 'status', rule: 'in' })
    })

    test("lists the fields' built-in rules field by field in declared order, then the own rules in declared order", () => {
      rules.declare(['nameHasNoSlash'], { field: 'name' })
      rules.declare(['succeededHasAttempts'])

      expect(brokenRules(errorsFor(download({ link: '', name: 'a/b', status: 'succeeded', size: 'big' })))).toEqual([
        { field: 'link', rule: 'required' },
        { field: 'size', rule: 'type' },
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: null, rule: 'succeededHasAttempts' }
      ])
    })

    test('skips the own rules pointing at a field that broke required', () => {
      rules.declare(['nameHasNoSlash'], { field: 'name' })

      expect(brokenRules(errorsFor(download({ ...values, name: null })))).toEqual([{ field: 'name', rule: 'required' }])
    })
  })

  describe('#awaitErrorsFor', () => {
    test('is empty when no rule is broken', async () => {
      rules.declare(['nameIsFree', 'nameHasNoSlash'], { field: 'name' })

      expect(await awaitErrorsFor(download(values))).toEqual([])
    })

    test('awaits an async rule of its own, and runs the synchronous ones as errorsFor does', async () => {
      rules.declare(['nameIsFree'], { field: 'name' })
      rules.declare(['succeededHasAttempts'])

      const errors = await awaitErrorsFor(download({ ...values, name: 'taken.pdf', status: 'succeeded' }))

      expect(errors[0]).toBeInstanceOf(ValidationError)
      expect(errors.map(error => error.toObject())).toEqual([
        { owner: 'Download', field: 'name', rule: 'nameIsFree' },
        { owner: 'Download', field: null, rule: 'succeededHasAttempts' }
      ])
    })

    test("lists the fields' built-in rules first, then the own rules in declared order", async () => {
      rules.declare(['succeededHasAttempts'])
      rules.declare(['nameIsFree'], { field: 'name' })

      expect(brokenRules(await awaitErrorsFor(download({ ...values, name: 'taken.pdf', status: 'succeeded', size: 'big' })))).toEqual([
        { field: 'size', rule: 'type' },
        { field: null, rule: 'succeededHasAttempts' },
        { field: 'name', rule: 'nameIsFree' }
      ])
    })

    test('skips the own rules pointing at a field that broke required', async () => {
      rules.declare(['nameIsFree'], { field: 'name' })

      expect(brokenRules(await awaitErrorsFor(download({ ...values, name: null })))).toEqual([{ field: 'name', rule: 'required' }])
    })
  })
})
