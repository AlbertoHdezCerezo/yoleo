import { BaseDefinition, DeclarationError, Field, Fields } from '../../../src/lib/declarations/index.js'

const names = fields => fields.all.map(field => field.name)

describe('Fields', () => {
  let fields

  beforeEach(() => {
    fields = new Fields()
  })

  describe('#declare', () => {
    test('records the fields in declared order', () => {
      fields.declare(new Field('link', String))
      fields.declare(new Field('name', String))

      expect(names(fields)).toEqual(['link', 'name'])
    })
  })

  describe('#all', () => {
    test('is empty when nothing is declared', () => {
      expect(fields.all).toEqual([])
    })
  })

  describe('#declares', () => {
    test('is whether a field of that name is declared', () => {
      fields.declare(new Field('link', String))

      expect(fields.declares('link')).toBe(true)
      expect(fields.declares('lnik')).toBe(false)
    })
  })

  describe('#copy', () => {
    test('starts with every field of the original', () => {
      fields.declare(new Field('name', String))

      expect(names(fields.copy())).toEqual(['name'])
    })

    test('adds to the copy without changing the original', () => {
      fields.declare(new Field('name', String))
      fields.copy().declare(new Field('size', Number))

      expect(names(fields)).toEqual(['name'])
    })
  })

  describe('#validateDeclarations', () => {
    const definition = new BaseDefinition(class Download {})

    test('passes for valid declarations', () => {
      fields.declare(new Field('name', String))
      fields.declare(new Field('size', Number))

      expect(() => fields.validateDeclarations(definition)).not.toThrow()
    })

    test('refuses a field declared twice, naming the owner', () => {
      fields.declare(new Field('name', String))
      fields.declare(new Field('name', Number))

      expect(() => fields.validateDeclarations(definition)).toThrow(expect.objectContaining({
        constructor: DeclarationError,
        owner: 'Download'
      }))
    })

    test('refuses a field whose own declaration is wrong', () => {
      fields.declare(new Field('createdAt', Date))

      expect(() => fields.validateDeclarations(definition)).toThrow(DeclarationError)
    })
  })
})
