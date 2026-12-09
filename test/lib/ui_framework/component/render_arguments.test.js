import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { ComponentDefinition } from '../../../../src/lib/ui_framework/component/definition.js'
import { ComponentRenderArguments } from '../../../../src/lib/ui_framework/component/render_arguments.js'
import { ComponentSlot } from '../../../../src/lib/ui_framework/component/slots/component_slot.js'
import { Slot } from '../../../../src/lib/ui_framework/component/slots/slot.js'
import { SlotDeclaration } from '../../../../src/lib/ui_framework/component/slots/slot_declaration.js'
import { VariantDefinition } from '../../../../src/lib/ui_framework/component/variant_definition.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

class Hint extends BaseComponent {
  static {
    this.identifier = 'yo-common--hint'
    this.rendersOne('default')
  }
}

const start = { identifier: 'yo-downloads--new-download', method: 'start' }

const button = () => {
  const definition = new ComponentDefinition(class Example {})
  definition.declareTag('button', ['button', 'a'])
  definition.declareVariant(new VariantDefinition('size', { small: '', medium: '' }, { default: 'medium' }))
  definition.declareVariant(new VariantDefinition('busy', { false: '', true: '' }, { default: false }))
  definition.declareValue('count', StimulusValueTypes.Number)
  definition.declareValue('align', StimulusValueTypes.String, { default: 'start', in: ['start', 'end'] })
  definition.declareProp('download')
  definition.declareSlot(new SlotDeclaration('default', { required: true }))
  definition.declareSlot(new SlotDeclaration('items', { many: true, required: true }))
  definition.declareActions({ press: 'click' })
  return { identifier: 'yo-common--button', definition }
}

const slots = { default: 'Download', items: ['One'] }

describe('ComponentRenderArguments', () => {
  describe('constructor', () => {
    test.each([
      ['a tag that is not allowed', { tag: 'div' }],
      ['an unknown variant or argument', { colour: 'red' }],
      ['an unknown value', { values: { cuont: 1 } }],
      ['a variant passed as a value', { values: { size: 'small' } }],
      ['a value of the wrong type', { values: { count: '1' } }],
      ['a value outside its in list', { values: { align: 'middle' } }],
      ['a variant key that is not declared', { size: 'huge' }],
      ['a string for a yes/no variant', { busy: 'true' }],
      ['an unknown prop', { props: { downlaod: {} } }],
      ['an unknown slot', { slots: { ...slots, icon: 'x' } }],
      ['a required slot left out', { slots: { items: ['One'] } }],
      ['a required slot left empty', { slots: { ...slots, default: null } }],
      ['a required repeated slot with no part', { slots: { ...slots, items: [] } }],
      ['an unknown action', { actions: { click: start } }],
      ['data-component', { data: { component: 'common--link' } }],
      ['data-controller', { data: { controller: 'yo-common--link' } }],
      ['data-action', { data: { action: 'click->yo-common--link#go' } }],
      ['the data attribute of a variant', { data: { size: 'huge' } }],
      ['a Stimulus attribute of the component', { data: { 'yo-common--button-size-value': 'huge' } }]
    ])('refuses %s', (_, passed) => {
      expect(() => new ComponentRenderArguments(button(), { slots, ...passed })).toThrow(ArgumentError)
    })

    test('reads each value and variant by name: the one passed, or the default', () => {
      const renderArguments = new ComponentRenderArguments(button(), { slots, busy: true, values: { count: 2 } })

      expect(renderArguments).toMatchObject({ count: 2, align: 'start', size: 'medium', busy: true })
    })

    test('reads an undefined value as one left out', () => {
      expect(new ComponentRenderArguments(button(), { slots, busy: undefined }).busy).toBe(false)
    })

    test('reads each prop by name', () => {
      const download = { title: 'A paper' }

      expect(new ComponentRenderArguments(button(), { slots, props: { download } }).download).toBe(download)
    })

    test('can be destructured by a declaration function', () => {
      const type = ({ tag, busy }) => `${tag}:${busy}`

      expect(type(new ComponentRenderArguments(button(), { slots, tag: 'a', busy: true }))).toBe('a:true')
    })
  })

  describe('constructor with the component\'s own validations', () => {
    // Button's definition, for a component class with the given static validations.
    const withValidations = (component) => {
      const { identifier, definition } = button()
      const copy = definition.copy(component)
      copy.declareValidations(Object.getOwnPropertyNames(component).filter(name => typeof component[name] === 'function'))
      return { identifier, definition: copy }
    }

    class Link {
      static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
    }

    test('accepts arguments every validation passes', () => {
      expect(() => new ComponentRenderArguments(withValidations(Link), { slots, tag: 'a', attributes: { href: '/downloads' } })).not.toThrow()
    })

    test('refuses arguments a validation fails', () => {
      expect(() => new ComponentRenderArguments(withValidations(Link), { slots, tag: 'a' })).toThrow(ArgumentError)
    })

    test('passes the values, variants, props and slots by name, defaults filled in, to each validation', () => {
      const received = []
      class Recorder {
        static busyCannotBeSmall ({ busy, size, download, slots }) { return received.push({ busy, size, download, items: slots.items.map(item => item.render()) }) > 0 }
      }

      new ComponentRenderArguments(withValidations(Recorder), { slots, busy: true, props: { download: 'paper' } }) // eslint-disable-line no-new -- built only to run the validations

      expect(received).toEqual([{ busy: true, size: 'medium', download: 'paper', items: ['One'] }])
    })
  })

  describe('#tag', () => {
    test('is the caller\'s tag, or the declared default', () => {
      expect(new ComponentRenderArguments(button(), { slots }).tag).toBe('button')
      expect(new ComponentRenderArguments(button(), { slots, tag: 'a' }).tag).toBe('a')
    })
  })

  describe('#values', () => {
    test('are the values the caller passed, without the variants', () => {
      expect(new ComponentRenderArguments(button(), { slots, busy: true, values: { count: 2 } }).values).toEqual({ count: 2 })
    })
  })

  describe('#slots', () => {
    const card = () => {
      const definition = new ComponentDefinition(class Card {})
      definition.declareSlot(new SlotDeclaration('heading'))
      definition.declareSlot(new SlotDeclaration('actions', { many: true }))
      definition.declareSlot(new SlotDeclaration('hint', { component: Hint }))
      return { identifier: 'yo-common--card', definition }
    }

    test('has every declared slot, an unfilled one empty or an empty list', () => {
      const { heading, actions, hint } = new ComponentRenderArguments(card(), {}).slots

      expect(heading).toBeInstanceOf(Slot)
      expect(heading.hasContent).toBe(false)
      expect(hint).toBeInstanceOf(ComponentSlot)
      expect(hint.hasContent).toBe(false)
      expect(actions).toEqual([])
    })

    test('has what the caller passed in a filled slot', () => {
      const { heading, actions } = new ComponentRenderArguments(card(), { slots: { heading: 'Recent', actions: ['Retry'] } }).slots

      expect(heading.render()).toBe('Recent')
      expect(actions.map(action => action.render())).toEqual(['Retry'])
    })
  })

  const passed = {
    id: 'start',
    props: { download: {} },
    classes: 'tw:w-full',
    attributes: { title: 'Start' },
    aria: { label: 'Start' },
    data: { testId: 'start' },
    slots,
    actions: { press: start }
  }

  describe.each(Object.keys(passed).filter(name => name !== 'slots'))('#%s', (name) => {
    test('is the caller\'s argument', () => {
      expect(new ComponentRenderArguments(button(), passed)[name]).toEqual(passed[name])
    })
  })

  describe('#withId', () => {
    class Field extends BaseComponent {
      static {
        this.identifier = 'yo-common--field'
        this.value('label', StimulusValueTypes.String)
        this.rendersOne('hint', { component: Hint })
        this.validates('idMustNotBeTheLabel')
      }

      static idMustNotBeTheLabel ({ id, label }) { return id !== label }
    }

    const field = () => new ComponentRenderArguments(Field, { values: { label: 'Name' }, slots: { hint: 'Up to 100 characters' } })

    test('is the same arguments with the id', () => {
      const original = field()
      const withId = original.withId('name')

      expect(withId.id).toBe('name')
      expect(withId.label).toBe('Name')
      expect(withId.values).toEqual({ label: 'Name' })
    })

    test('keeps the slots, without building them again', () => {
      const original = field()

      expect(original.withId('name').slots).toBe(original.slots)
    })

    test('runs the component\'s own validations again, which can read the id', () => {
      expect(() => field().withId('Name')).toThrow(ArgumentError)
    })
  })

  describe('#identifier and #definition', () => {
    test('are the component\'s', () => {
      const component = button()
      const renderArguments = new ComponentRenderArguments(component, { slots })

      expect(renderArguments.identifier).toBe('yo-common--button')
      expect(renderArguments.definition).toBe(component.definition)
    })
  })

  describe('with ComponentTemplateTools', () => {
    test('a template builds with the tools', () => {
      class Form extends BaseComponent {
        static { this.identifier = 'yo-downloads--form' }
        start () {}
      }

      expect(new ComponentRenderArguments(Form, {}).boundMethodToChildComponent('start')).toEqual({ identifier: 'yo-downloads--form', method: 'start' })
    })
  })
})
