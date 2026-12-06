import { BaseModel } from '../../../../src/lib/model/index.js'

class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String, { required: true })
    this.validates('nameHasNoSlash', { attribute: 'name' })
  }

  nameHasNoSlash () { return !this.name.includes('/') }
}

describe('ModelDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(Download.definition).toBe(Download.definition)
      expect(Download.definition.owner).toBe(Download)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      class SizedDownload extends Download {
        static { this.attribute('size', Number) }
      }

      expect(SizedDownload.definition.attributes.map(({ name }) => name)).toEqual(['id', 'name', 'size'])
      expect(Download.definition.attributes.map(({ name }) => name)).toEqual(['id', 'name'])
    })
  })

  describe('.storedIn', () => {
    test('declares the store', () => {
      expect(Download.definition.storeName).toBe('downloads')
    })

    test('declares the id attribute', () => {
      expect(Download.definition.declares('id')).toBe(true)
    })
  })

  describe('.attribute', () => {
    test('declares the attribute', () => {
      expect(Download.definition.declares('name')).toBe(true)
    })
  })

  describe('.validates', () => {
    test('declares the rules, pointing their errors at the attribute', () => {
      const errors = Download.definition.errorsFor(new Download({ name: 'a/b' }))

      expect(errors.map(({ attribute, rule }) => ({ attribute, rule }))).toEqual([{ attribute: 'name', rule: 'nameHasNoSlash' }])
    })
  })
})
