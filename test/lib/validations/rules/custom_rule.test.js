import { BaseValidationRule, CustomRule } from '../../../../src/lib/validations/index.js'

class Download {
  constructor (name) { this.name = name }
  nameHasNoSlash (errors) { if (this.name.includes('/')) errors.add('name', 'nameHasNoSlash') }
  async nameIsFree (errors) { if (await Promise.resolve(this.name === 'taken.pdf')) errors.add('name', 'nameIsFree') }
}

// The caller's collector, reduced to what a custom rule relies on.
const collector = () => {
  const reported = []
  return { reported, add: (field, rule) => reported.push({ field, rule }) }
}

describe('CustomRule', () => {
  describe('constructor', () => {
    test('builds a BaseValidationRule', () => {
      expect(new CustomRule('nameHasNoSlash')).toBeInstanceOf(BaseValidationRule)
    })
  })

  describe('#name', () => {
    test("is its method's name", () => {
      expect(new CustomRule('nameHasNoSlash').name).toBe('nameHasNoSlash')
    })
  })

  describe('#run', () => {
    test('calls the method, which reports what the instance breaks', () => {
      const errors = collector()
      new CustomRule('nameHasNoSlash').run(new Download('a/b'), errors)

      expect(errors.reported).toEqual([{ field: 'name', rule: 'nameHasNoSlash' }])
    })

    test('reports nothing for an instance that breaks nothing', () => {
      const errors = collector()
      new CustomRule('nameHasNoSlash').run(new Download('a.pdf'), errors)

      expect(errors.reported).toEqual([])
    })

    test("returns an async method's promise, reporting once it resolves", async () => {
      const errors = collector()
      await new CustomRule('nameIsFree').run(new Download('taken.pdf'), errors)

      expect(errors.reported).toEqual([{ field: 'name', rule: 'nameIsFree' }])
    })
  })
})
