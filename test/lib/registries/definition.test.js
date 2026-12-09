import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { RegistryDefinition } from '../../../src/lib/registries/definition.js'

class ComponentsRegistry {}

const definition = (...roots) => {
  const registryDefinition = new RegistryDefinition(ComponentsRegistry)
  registryDefinition.declareSuffix('_controller.js')
  roots.forEach((root) => registryDefinition.declareRoot(root))
  return registryDefinition
}

describe('RegistryDefinition', () => {
  describe('#copy', () => {
    test('copies the suffix and the roots, so the copy adds to them without changing the original', () => {
      const original = definition({ folder: 'app/components', namespace: null })

      const copy = original.copy(class extends ComponentsRegistry {})
      copy.declareRoot({ folder: 'lib/ui', namespace: 'Ui' })

      expect(copy.suffix).toBe('_controller.js')
      expect(copy.roots.map(({ folder }) => folder)).toEqual(['app/components', 'lib/ui'])
      expect(original.roots).toHaveLength(1)
    })
  })

  describe('#roots', () => {
    test('are the declared roots, in order, each saying whether it has a namespace', () => {
      const { roots } = definition({ folder: 'lib/ui', namespace: 'Ui' }, { folder: 'app/components', namespace: null })

      expect(roots.map(({ folder, namespace, hasNamespace }) => [folder, namespace, hasNamespace])).toEqual([
        ['lib/ui', 'Ui', true],
        ['app/components', null, false]
      ])
    })
  })

  describe('#validate', () => {
    test('accepts one root without a namespace and others with one', () => {
      expect(() => definition({ folder: 'app/components', namespace: null }, { folder: 'lib/ui', namespace: 'Ui' }).validate()).not.toThrow()
    })

    test('refuses a registry that declares no files', () => {
      const registryDefinition = new RegistryDefinition(ComponentsRegistry)
      registryDefinition.declareRoot({ folder: 'app/components', namespace: null })

      expect(() => registryDefinition.validate()).toThrow(DeclarationError)
    })

    test('refuses a registry that declares no root', () => {
      expect(() => definition().validate()).toThrow(DeclarationError)
    })

    test('refuses two roots without a namespace', () => {
      expect(() => definition({ folder: 'app', namespace: null }, { folder: 'other', namespace: null }).validate()).toThrow(DeclarationError)
    })

    test('refuses two roots with the same namespace', () => {
      expect(() => definition({ folder: 'lib/ui', namespace: 'Ui' }, { folder: 'lib/more', namespace: 'Ui' }).validate()).toThrow(DeclarationError)
    })
  })
})
