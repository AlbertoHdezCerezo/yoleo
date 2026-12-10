import { Controller } from '@hotwired/stimulus'
import { ComponentDefinitionDsl } from '../../../../../src/lib/ui_framework/component/mixins/component_definition_dsl.js'
import { ComponentDefinition } from '../../../../../src/lib/ui_framework/component/definition.js'
import { SlotDeclaration } from '../../../../../src/lib/ui_framework/component/slots/slot_declaration.js'
import { VariantDefinition } from '../../../../../src/lib/ui_framework/component/variant_definition.js'
import { DeclarationError } from '../../../../../src/lib/declarations/index.js'
import { DEFAULT_LANGUAGE, I18n, Translations } from '../../../../../src/lib/i18n/index.js'
import { StimulusValueTypes } from '../../../../../src/lib/ui_framework/index.js'

// A Stimulus controller with the mixin attached, as BaseComponent attaches it.
class DeclaringController extends Controller {
  static {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(ComponentDefinitionDsl))
  }
}

class Button extends DeclaringController {
  static {
    this.defaultTag('button', { allowed: ['button', 'a'] })
    this.value('count', StimulusValueTypes.Number, { default: 1 })
    this.prop('download')
    this.variants('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
    this.classes('tw:inline-flex')
    this.classes('tw:ring')
    this.attribute({ type: 'button' })
    this.aria({ busy: false })
    this.data({ testId: 'start' })
    this.target('label')
    this.rendersOne('default', { required: true })
    this.rendersMany('items')
    this.actions({ press: 'click' })
    this.validates('linkMustHaveAnHref')
  }

  static linkMustHaveAnHref () { return true }
}

class DangerButton extends Button {
  static linkMustHaveAnHref () { return false }

  static {
    this.classes('tw:text-danger')
    this.target('icon')
  }
}

describe('ComponentDefinitionDsl', () => {
  describe('.identifier', () => {
    class Registered extends DeclaringController {
      static { this.identifier = 'yo-ui--registered' }
    }
    class Subclass extends Registered {}

    test('is kept in the class\'s own definition', () => {
      expect(Registered.identifier).toBe('yo-ui--registered')
      expect(Registered.definition.identifier).toBe('yo-ui--registered')
    })

    test('is not inherited by a subclass', () => {
      expect(() => Subclass.identifier).toThrow(DeclarationError)
    })
  })

  describe('.definition', () => {
    test('is the class\'s own definition', () => {
      expect(Button.definition).toBeInstanceOf(ComponentDefinition)
      expect(Button.definition).toBe(Button.definition)
    })

    test('starts empty on the class the mixin is attached to', () => {
      expect(DeclaringController.definition.actions).toEqual({})
      expect(DeclaringController.values).toEqual({})
    })

    test('starts as a copy of the parent\'s, which it does not change', () => {
      expect(DangerButton.definition).not.toBe(Button.definition)
      expect(DangerButton.definition.classesFor({ size: 'medium' })).toEqual(['tw:inline-flex', 'tw:ring', 'tw:text-danger', 'tw:h-9'])
      expect(Button.definition.classesFor({ size: 'medium' })).toEqual(['tw:inline-flex', 'tw:ring', 'tw:h-9'])
    })
  })

  describe('.values', () => {
    test('are the values and variants, as Stimulus reads them', () => {
      expect(Button.values).toEqual({
        count: { type: Number, default: 1 },
        size: { type: String, default: 'medium' }
      })
    })
  })

  describe('.targets', () => {
    test('are the declared targets, the parent\'s included', () => {
      expect(Button.targets).toEqual(['label'])
      expect(DangerButton.targets).toEqual(['label', 'icon'])
    })
  })

  describe('.defaultTag', () => {
    test('declares the tag and the allowed tags', () => {
      expect(Button.definition.tag).toEqual({ name: 'button', allowed: ['button', 'a'] })
    })
  })

  describe('.value', () => {
    test('declares a value with its type and options', () => {
      expect(Button.definition.values).toEqual([{ name: 'count', type: StimulusValueTypes.Number, default: 1, allowed: undefined }])
    })
  })

  describe('.prop', () => {
    test('declares a prop', () => {
      expect(Button.definition.props).toEqual(['download'])
    })
  })

  describe('.variants', () => {
    test('declares a variant', () => {
      const [variant] = Button.definition.variants

      expect(variant).toBeInstanceOf(VariantDefinition)
      expect(variant.name).toBe('size')
      expect(variant.classesFor('small')).toBe('tw:h-7')
    })
  })

  describe('.classes', () => {
    test('declares base classes', () => {
      expect(Button.definition.classesFor({ size: 'small' })).toEqual(['tw:inline-flex', 'tw:ring', 'tw:h-7'])
    })
  })

  describe('.attribute', () => {
    test('declares HTML attributes', () => {
      expect(Button.definition.attributesFor({})).toEqual({ type: 'button' })
    })
  })

  describe('.aria', () => {
    test('declares ARIA attributes', () => {
      expect(Button.definition.ariaFor({})).toEqual({ busy: false })
    })
  })

  describe('.data', () => {
    test('declares data attributes', () => {
      expect(Button.definition.dataFor({ size: 'small' })).toEqual({ testId: 'start', size: 'small' })
    })
  })

  describe('.target', () => {
    test('declares a target', () => {
      expect(Button.definition.targets).toEqual(['label'])
    })
  })

  describe('.rendersOne', () => {
    test('declares a slot for one part', () => {
      const [slotDeclaration] = Button.definition.slotDeclarations

      expect(slotDeclaration).toBeInstanceOf(SlotDeclaration)
      expect([slotDeclaration.name, slotDeclaration.many, slotDeclaration.required, slotDeclaration.component]).toEqual(['default', false, true, undefined])
    })
  })

  describe('.rendersMany', () => {
    test('declares a slot for a repeated part, optional by default', () => {
      const slotDeclaration = Button.definition.slotDeclarations[1]

      expect([slotDeclaration.name, slotDeclaration.many, slotDeclaration.required, slotDeclaration.component]).toEqual(['items', true, false, undefined])
    })
  })

  describe('.actions', () => {
    test('declares the actions and their events', () => {
      expect(Button.definition.actions).toEqual({ press: ['click'] })
    })
  })

  describe('.validates', () => {
    test('declares the component\'s own validations by name, which a subclass inherits', () => {
      expect(Button.definition.failedValidations({})).toEqual([])
      expect(DangerButton.definition.failedValidations({})).toEqual(['linkMustHaveAnHref'])
    })
  })

  describe('.translations', () => {
    class Dialog extends DeclaringController {
      static { this.translations(new Translations({ en: { close: 'Close' }, de: { close: 'Schließen' } })) }
    }
    class ConfirmationDialog extends Dialog {}
    class NoticeDialog extends Dialog {
      static { this.translations(new Translations({ en: { close: 'Dismiss' } })) }
    }

    afterEach(() => {
      I18n.use(DEFAULT_LANGUAGE)
    })

    test('declares the sidecar translations the component prints', () => {
      I18n.use('de')

      expect(Dialog.definition.translate('close')).toBe('Schließen')
    })

    test('are inherited by a subclass, unless it declares its own', () => {
      expect(ConfirmationDialog.definition.translate('close')).toBe('Close')
      expect(NoticeDialog.definition.translate('close')).toBe('Dismiss')
    })
  })

  describe('.t', () => {
    class Dialog extends DeclaringController {
      static { this.translations(new Translations({ en: { closeNamed: 'Close %{name}' } })) }
    }

    test('is a text of its translations, where no template runs', () => {
      expect(Dialog.t('closeNamed', { name: 'Notices' })).toBe('Close Notices')
    })
  })
})
