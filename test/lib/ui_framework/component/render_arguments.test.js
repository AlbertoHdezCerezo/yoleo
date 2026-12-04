/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { Component } from '../../../../src/lib/ui_framework/component/component.js'
import { ComponentDefinition } from '../../../../src/lib/ui_framework/component/definition.js'
import { ComponentRenderArguments } from '../../../../src/lib/ui_framework/component/render_arguments.js'
import { VariantDefinition } from '../../../../src/lib/ui_framework/component/variant_definition.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { HtmlTag } from '../../../../src/lib/ui_framework/html/html_tag.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

const start = { identifier: 'yo-downloads--new-download', method: 'start' }

const button = () => {
  const definition = new ComponentDefinition(class Example {})
  definition.declareTag('button', ['button', 'a'])
  definition.declareVariant(new VariantDefinition('size', { small: '', medium: '' }, { default: 'medium' }))
  definition.declareVariant(new VariantDefinition('busy', { false: '', true: '' }, { default: false }))
  definition.declareValue('count', StimulusValueTypes.Number)
  definition.declareValue('align', StimulusValueTypes.String, { default: 'start', in: ['start', 'end'] })
  definition.declareProp('download')
  definition.declareSlot({ name: 'default', many: false, required: true })
  definition.declareSlot({ name: 'items', many: true, required: true })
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
      definition.declareSlot({ name: 'heading', many: false, required: false })
      definition.declareSlot({ name: 'actions', many: true, required: false })
      return { identifier: 'yo-common--card', definition }
    }

    test('has every declared slot, an unfilled one as undefined or an empty list', () => {
      expect(new ComponentRenderArguments(card(), {}).slots).toEqual({ heading: undefined, actions: [] })
    })

    test('has what the caller passed in a filled slot', () => {
      expect(new ComponentRenderArguments(card(), { slots: { heading: 'Recent', actions: ['Retry'] } }).slots)
        .toEqual({ heading: 'Recent', actions: ['Retry'] })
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

  describe.each(Object.keys(passed))('#%s', (name) => {
    test('is the caller\'s argument', () => {
      expect(new ComponentRenderArguments(button(), passed)[name]).toEqual(passed[name])
    })
  })

  describe('with the tools a template builds with', () => {
    class Form extends Component {
      static {
        this.identifier = 'yo-downloads--form'
        this.target('list')
      }

      start () {}
    }

    const form = () => new ComponentRenderArguments(Form, {})

    describe('#htmlTag', () => {
      test('builds an element for the template', () => {
        const tag = form().htmlTag('p', { id: 'hint', aria: { live: 'polite' } })
        const container = document.createElement('div')
        render(tag.render('Up to 100 MB'), container)
        const element = container.firstElementChild

        expect(element.id).toBe('hint')
        expect(element.getAttribute('aria-live')).toBe('polite')
        expect(tag).toBeInstanceOf(HtmlTag)
        expect(element.textContent).toBe('Up to 100 MB')
      })

      test('refuses an attribute the attribute classes refuse', () => {
        expect(() => form().htmlTag('p', { attributes: { onclick: 'alert(1)' } })).toThrow(ArgumentError)
      })
    })

    describe('#stimulus', () => {
      test('builds Stimulus attributes with the component\'s identifier', () => {
        expect(form().stimulus.target('list').domAttributeName).toBe('data-yo-downloads--form-target')
      })
    })

    describe('#boundMethodToChildComponent', () => {
      test('names one of the component\'s methods with its identifier', () => {
        expect(form().boundMethodToChildComponent('start')).toEqual({ identifier: 'yo-downloads--form', method: 'start' })
      })

      test.each(['strat', 'connect', 'constructor', 'identifier'])('refuses %j, which the component does not define', (name) => {
        expect(() => form().boundMethodToChildComponent(name)).toThrow(ArgumentError)
      })
    })
  })
})
