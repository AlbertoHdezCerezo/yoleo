import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { CallbackDeclaration } from '../../../src/lib/models/callback_declaration.js'
import { ModelDefinition } from '../../../src/lib/models/definition.js'

class Download {
  calls = []

  async stampUpdatedAt () {
    await Promise.resolve()
    this.calls.push('stampUpdatedAt')
  }
}

describe('CallbackDeclaration', () => {
  describe('#moment', () => {
    test('is the moment it was declared for', () => {
      expect(new CallbackDeclaration('beforeSave', 'stampUpdatedAt').moment).toBe('beforeSave')
    })
  })

  describe('#runOn', () => {
    test('runs the method on the model, waiting for it to finish', async () => {
      const download = new Download()

      await new CallbackDeclaration('beforeSave', 'stampUpdatedAt').runOn(download)

      expect(download.calls).toEqual(['stampUpdatedAt'])
    })
  })

  describe('#validateDeclaration', () => {
    test('accepts a method the model defines', () => {
      expect(() => new CallbackDeclaration('beforeSave', 'stampUpdatedAt').validateDeclaration(new ModelDefinition(Download))).not.toThrow()
    })

    test('raises a DeclarationError for a method the model does not define', () => {
      expect(() => new CallbackDeclaration('beforeSave', 'stampCreatedAt').validateDeclaration(new ModelDefinition(Download))).toThrow(DeclarationError)
    })
  })
})
