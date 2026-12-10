import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { ComponentDefinition } from '../../../../src/lib/ui_framework/component/definition.js'
import { ComponentRenderArguments } from '../../../../src/lib/ui_framework/component/render_arguments.js'
import { VariantDefinition } from '../../../../src/lib/ui_framework/component/variant_definition.js'
import { SlotDeclaration } from '../../../../src/lib/ui_framework/component/slots/slot_declaration.js'
import { DeclarationError } from '../../../../src/lib/declarations/index.js'
import { Translations } from '../../../../src/lib/i18n/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

const size = () => new VariantDefinition('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
const busy = () => new VariantDefinition('busy', { false: '', true: 'tw:opacity-60' }, { default: false })

describe('ComponentDefinition', () => {
  let definition

  beforeEach(() => {
    definition = new ComponentDefinition(class Example {})
  })

  describe('#identifier', () => {
    test('is the identifier the registry sets', () => {
      definition.identifier = 'yo-ui--button'

      expect(definition.identifier).toBe('yo-ui--button')
    })

    test('refuses to be read before it is set', () => {
      expect(() => definition.identifier).toThrow(DeclarationError)
    })

    test('is not copied, so a subclass never has its parent\'s', () => {
      definition.identifier = 'yo-ui--button'

      expect(() => definition.copy(class DangerButton {}).identifier).toThrow(DeclarationError)
    })
  })

  describe('#ownerName', () => {
    test('is the identifier once the component is registered', () => {
      definition.identifier = 'yo-ui--button'

      expect(definition.ownerName).toBe('yo-ui--button')
    })

    test('is the class name until then', () => {
      expect(definition.ownerName).toBe('Example')
    })
  })

  describe('#copy', () => {
    test('starts with every declaration of the original', () => {
      definition.declareTag('button')
      definition.declareValue('count', StimulusValueTypes.Number)
      definition.declareActions({ press: 'click' })
      const copy = definition.copy(class Copy {})

      expect(copy.tag.name).toBe('button')
      expect(copy.values.map(value => value.name)).toEqual(['count'])
      expect(copy.actions).toEqual({ press: ['click'] })
    })

    test('reads the original\'s translations until it declares its own', () => {
      definition.declareTranslations(new Translations({ en: { close: 'Close' } }))
      const copy = definition.copy(class Copy {})

      expect(copy.translate('close')).toBe('Close')
      copy.declareTranslations(new Translations({ en: { close: 'Dismiss' } }))
      expect(copy.translate('close')).toBe('Dismiss')
      expect(definition.translate('close')).toBe('Close')
    })

    test('adds to the copy without changing the original', () => {
      definition.declareClasses('tw:inline-flex')
      const copy = definition.copy(class Copy {})
      copy.declareClasses('tw:text-danger')
      copy.declareAria({ busy: true })
      copy.declareTarget('panel')

      expect(definition.classesFor({})).toEqual(['tw:inline-flex'])
      expect(definition.ariaFor({})).toEqual({})
      expect(definition.targets).toEqual([])
    })
  })

  describe('#declareTag', () => {
    test('replaces the default tag, div', () => {
      expect(definition.tag).toEqual({ name: 'div' })

      definition.declareTag('button', ['button', 'a'])

      expect(definition.tag).toEqual({ name: 'button', allowed: ['button', 'a'] })
    })
  })

  describe('#declareValue', () => {
    test('starts from the type\'s empty value without a default', () => {
      definition.declareValue('label', StimulusValueTypes.String)
      definition.declareValue('items', StimulusValueTypes.Array)
      definition.declareValue('count', StimulusValueTypes.Number, { default: 1, in: [1, 2] })

      expect(definition.values).toEqual([
        { name: 'label', type: StimulusValueTypes.String, default: '', allowed: undefined },
        { name: 'items', type: StimulusValueTypes.Array, default: [], allowed: undefined },
        { name: 'count', type: StimulusValueTypes.Number, default: 1, allowed: [1, 2] }
      ])
    })
  })

  describe('#valueDeclarations', () => {
    test('lists the values, then the variants as values limited to their keys', () => {
      definition.declareVariant(size())
      definition.declareValue('count', StimulusValueTypes.Number)

      expect(definition.valueDeclarations.map(({ name, default: defaultValue, allowed }) => [name, defaultValue, allowed])).toEqual([
        ['count', 0, undefined],
        ['size', 'medium', ['small', 'medium']]
      ])
    })
  })

  describe('#stimulusValues', () => {
    test('declares the values and variants as Stimulus reads them', () => {
      definition.declareValue('count', StimulusValueTypes.Number, { default: 1 })
      definition.declareVariant(busy())

      expect(definition.stimulusValues).toEqual({
        count: { type: Number, default: 1 },
        busy: { type: Boolean, default: false }
      })
    })
  })

  describe('#classesFor', () => {
    test('lists the base classes, then the chosen variants\' classes', () => {
      definition.declareClasses('tw:inline-flex')
      definition.declareVariant(size())
      definition.declareClasses('tw:ring')

      expect(definition.classesFor({ size: 'small' })).toEqual(['tw:inline-flex', 'tw:ring', 'tw:h-7'])
    })
  })

  describe('#attributesFor', () => {
    test('calls functions on the context and keeps fixed values', () => {
      definition.declareAttributes({ role: 'menuitem', type: ({ tag }) => (tag === 'button' ? 'button' : null) })

      expect(definition.attributesFor({ tag: 'a' })).toEqual({ role: 'menuitem', type: null })
    })
  })

  describe('#declareAttributes', () => {
    test('adds keys or replaces them when called again', () => {
      definition.declareAttributes({ role: 'menuitem', tabindex: '0' })
      definition.declareAttributes({ tabindex: '-1' })

      expect(definition.attributesFor({})).toEqual({ role: 'menuitem', tabindex: '-1' })
    })
  })

  describe('#ariaFor', () => {
    test('calls functions on the context', () => {
      definition.declareAria({ busy: ({ busy }) => busy })

      expect(definition.ariaFor({ busy: true })).toEqual({ busy: true })
    })
  })

  describe('#declareAria', () => {
    test('adds keys or replaces them when called again', () => {
      definition.declareAria({ checked: false, disabled: false })
      definition.declareAria({ checked: true })

      expect(definition.ariaFor({})).toEqual({ checked: true, disabled: false })
    })
  })

  describe('#dataFor', () => {
    test('lists the declared data, then each variant\'s chosen key', () => {
      definition.declareData({ section: ({ tag }) => tag })
      definition.declareVariant(busy())

      expect(definition.dataFor({ tag: 'li', busy: true })).toEqual({ section: 'li', busy: 'true' })
    })
  })

  describe('#declareData', () => {
    test('adds keys or replaces them when called again', () => {
      definition.declareData({ testId: 'downloads', section: 'list' })
      definition.declareData({ testId: 'documents' })

      expect(definition.dataFor({})).toEqual({ testId: 'documents', section: 'list' })
    })
  })

  describe('#declareActions', () => {
    test('lists each action\'s events', () => {
      definition.declareActions({ press: 'click', open: ['click', 'keydown.enter'] })

      expect(definition.actions).toEqual({ press: ['click'], open: ['click', 'keydown.enter'] })
    })

    test('adds actions or replaces their events when called again', () => {
      definition.declareActions({ open: 'click', remove: 'click' })
      definition.declareActions({ open: 'dblclick' })

      expect(definition.actions).toEqual({ open: ['dblclick'], remove: ['click'] })
    })
  })

  describe('#declareProp', () => {
    test('lists the props, in order', () => {
      definition.declareProp('download')
      definition.declareProp('folder')

      expect(definition.props).toEqual(['download', 'folder'])
    })
  })

  describe('#declareTarget', () => {
    test('lists the targets, in order', () => {
      definition.declareTarget('panel')
      definition.declareTarget('list')

      expect(definition.targets).toEqual(['panel', 'list'])
    })
  })

  describe('#declareSlot', () => {
    test('lists the slot declarations, in order', () => {
      definition.declareSlot(new SlotDeclaration('default', { required: true }))
      definition.declareSlot(new SlotDeclaration('items', { many: true }))

      expect(definition.slotDeclarations.map(slotDeclaration => slotDeclaration.name)).toEqual(['default', 'items'])
    })
  })

  describe('#instantiateComponentSlots', () => {
    test('instantiates every declared slot by name, from what the caller passed for it', () => {
      definition.declareSlot(new SlotDeclaration('default'))
      definition.declareSlot(new SlotDeclaration('items', { many: true }))

      const { default: label, items } = definition.instantiateComponentSlots({ default: 'Download' })

      expect(label.render()).toBe('Download')
      expect(items).toEqual([])
    })
  })

  describe('#translate', () => {
    test('is the key\'s text in the declared translations', () => {
      definition.declareTranslations(new Translations({ en: { sites: { one: '%{count} site', other: '%{count} sites' } } }))

      expect(definition.translate('sites', { count: 3 })).toBe('3 sites')
    })

    test('refuses a component that declares no translations, naming it', () => {
      expect(() => definition.translate('close')).toThrow(ArgumentError)
      expect(() => definition.translate('close')).toThrow(expect.objectContaining({ component: 'Example', key: 'close' }))
    })
  })

  describe('#definesMethod', () => {
    class Form extends BaseComponent {
      start () {}
      get label () { return this.element.title }
    }

    test('is true for an instance method of the component', () => {
      expect(Form.definition.definesMethod('start')).toBe(true)
    })

    test.each(['strat', 'connect', 'dispatch', 'constructor', 'identifier', 'label'])('is false for %j, which is not a method of the component', (name) => {
      expect(Form.definition.definesMethod(name)).toBe(false)
    })
  })

  describe('#failedValidations', () => {
    class Link {
      static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
      static inactiveCannotBeLoading ({ inactive, loading }) { return !(inactive && loading) }
    }

    test('lists the declared validations whose static method returns false for the arguments, in order', () => {
      const link = new ComponentDefinition(Link)
      link.declareValidations(['linkMustHaveAnHref'])
      link.declareValidations(['inactiveCannotBeLoading'])

      expect(link.failedValidations({ tag: 'a', inactive: true, loading: true })).toEqual(['linkMustHaveAnHref', 'inactiveCannotBeLoading'])
      expect(link.failedValidations({ tag: 'a', attributes: { href: '/downloads' } })).toEqual([])
    })
  })

  describe('#validate', () => {
    // A component whose static block runs `declare`.
    const component = (declare, identifier = 'yo-ui--example') => class extends BaseComponent {
      static {
        this.identifier = identifier
        declare(this)
      }

      static linkMustHaveAnHref () { return true }

      press () {}
      open () {}
    }

    test('accepts a correct definition', () => {
      const Example = component((c) => {
        c.defaultTag('button', { allowed: ['button', 'a'] })
        c.variants('size', { small: '', medium: '' }, { default: 'medium' })
        c.value('count', StimulusValueTypes.Number)
        c.aria({ busy: false })
        c.actions({ press: 'click' })
        c.validates('linkMustHaveAnHref')
      })

      expect(() => Example.definition.validate()).not.toThrow()
    })

    test('accepts the actions a subclass inherits with their methods', () => {
      const Parent = component((c) => c.actions({ press: 'click' }))
      class Child extends Parent {
        static { this.identifier = 'yo-ui--child' }
      }

      expect(() => Child.definition.validate()).not.toThrow()
    })

    test.each([
      ['a value declared twice', (c) => { c.value('busy', StimulusValueTypes.Boolean); c.value('busy', StimulusValueTypes.Boolean) }],
      ['a variant with the name of a value', (c) => { c.value('size', StimulusValueTypes.String); c.variants('size', { small: '' }, { default: 'small' }) }],
      ['a prop with the name of a value', (c) => { c.value('items', StimulusValueTypes.Array); c.prop('items') }],
      ['a target declared twice', (c) => { c.target('panel'); c.target('panel') }],
      ['a slot declared twice', (c) => { c.rendersOne('icon'); c.rendersMany('icon') }],
      ['a value named after a render argument', (c) => c.value('classes', StimulusValueTypes.String)],
      ['a prop named after a render argument', (c) => c.prop('tag')],
      ['a variant named after a render argument', (c) => c.variants('data', { a: '' }, { default: 'a' })],
      ['a variant named after a framework data attribute', (c) => c.variants('controller', { a: '' }, { default: 'a' })],
      ['a data key the framework writes', (c) => c.data({ action: 'click->x#y' })],
      ['a data key with the name of a variant', (c) => { c.variants('size', { small: '' }, { default: 'small' }); c.data({ size: 'large' }) }],
      ['a variant default that is not one of its keys', (c) => c.variants('size', { small: '', medium: '' }, { default: 'huge' })],
      ['a yes/no variant with a string default', (c) => c.variants('busy', { false: '', true: '' }, { default: 'true' })],
      ['a value default outside its in list', (c) => c.value('align', StimulusValueTypes.String, { default: 'middle', in: ['start', 'end'] })],
      ['an action named after a Stimulus member', (c) => c.actions({ connect: 'click' })],
      ['an action named after a BaseComponent member', (c) => c.actions({ props: 'click' })],
      ['an action with no method of its name', (c) => c.actions({ close: 'click' })],
      ['a validation with no static method of its name', (c) => c.validates('nameMustBeShort')],
      ['a validation named after a static member of the framework', (c) => c.validates('render')],
      ['a default tag outside its allowed tags', (c) => c.defaultTag('span', { allowed: ['button', 'a'] })],
      ['a tag that is not a plain tag name', (c) => c.defaultTag('<button onclick>')],
      ['a value default of the wrong type', (c) => c.value('count', StimulusValueTypes.Number, { default: '3' })],
      ['a value name that is not camelCase', (c) => c.value('is-busy', StimulusValueTypes.Boolean)],
      ['an action on an unknown key filter', (c) => c.actions({ open: 'keydown.return' })],
      ['an unknown ARIA attribute', (c) => c.aria({ expandd: true })],
      ['an invalid HTML attribute', (c) => c.attribute({ srcdoc: '<p>' })],
      ['an invalid data key', (c) => c.data({ 'Test-Id': 'x' })],
      ['a target name that is not camelCase', (c) => c.target('Panel')]
    ])('refuses %s', (_, declare) => {
      expect(() => component(declare).definition.validate()).toThrow(DeclarationError)
    })

    // Every argument ComponentRenderArguments reads by name, so a value or prop
    // can never hide one of them.
    test.each(Object.getOwnPropertyNames(ComponentRenderArguments.prototype).filter(name => name !== 'constructor'))(
      'refuses a value named %j, which the render arguments already use', (name) => {
        expect(() => component((c) => c.value(name, StimulusValueTypes.String)).definition.validate()).toThrow(DeclarationError)
      }
    )

    test('refuses a component that is not registered', () => {
      class Unregistered extends BaseComponent {}

      expect(() => Unregistered.definition.validate()).toThrow(DeclarationError)
    })

    test('names the component by its identifier in the error', () => {
      expect(() => component((c) => c.defaultTag('span', { allowed: ['button'] })).definition.validate())
        .toThrow(expect.objectContaining({ owner: 'yo-ui--example' }))
    })

    test('refuses an invalid identifier', () => {
      expect(() => component(() => {}, 'Yo_Button').definition.validate()).toThrow(DeclarationError)
    })
  })
})
