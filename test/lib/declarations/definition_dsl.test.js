import { DeclarationError, definitionDsl, extend } from '../../../src/lib/declarations/index.js'

class NamedDefinition {
  owner
  name = null

  constructor (owner) {
    this.owner = owner
  }

  copy (owner) {
    const copy = new NamedDefinition(owner)
    copy.name = this.name
    return copy
  }
}

const NamedDsl = definitionDsl(NamedDefinition, {
  named (name) { this.definition.name = name }
})

class BaseStage {
  static { extend(this, NamedDsl) }
}

class CheckStage extends BaseStage {
  static { this.named('check') }
}

describe('definitionDsl', () => {
  describe('the definition getter', () => {
    test('starts the first class with the mixin with a new definition it owns', () => {
      expect(BaseStage.definition).toBeInstanceOf(NamedDefinition)
      expect(BaseStage.definition.owner).toBe(BaseStage)
    })

    test('keeps one definition per class', () => {
      expect(CheckStage.definition).toBe(CheckStage.definition)
      expect(CheckStage.definition).not.toBe(BaseStage.definition)
    })

    test("starts a subclass's from a copy of its parent's, which the subclass owns", () => {
      class StrictCheckStage extends CheckStage {}

      expect(StrictCheckStage.definition.name).toBe('check')
      expect(StrictCheckStage.definition.owner).toBe(StrictCheckStage)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      class RenamedStage extends CheckStage {
        static { this.named('renamed') }
      }

      expect(RenamedStage.definition.name).toBe('renamed')
      expect(CheckStage.definition.name).toBe('check')
    })
  })

  describe('the declaration sets', () => {
    test('merges them into one mixin', () => {
      const Dsl = definitionDsl(NamedDefinition, { named (name) { this.definition.name = name } }, { label () {} })

      expect(Object.keys(Dsl)).toEqual(['definition', 'named', 'label'])
    })

    test('refuses two sets defining the same member', () => {
      expect(() => definitionDsl(NamedDefinition, { named () {} }, { named () {} })).toThrow(DeclarationError)
    })

    test('refuses a set defining the definition getter', () => {
      expect(() => definitionDsl(NamedDefinition, { definition () {} })).toThrow(DeclarationError)
    })
  })
})
