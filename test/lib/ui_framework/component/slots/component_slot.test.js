/**
 * @jest-environment jsdom
 */
import { html, nothing, render } from 'lit-html'
import { BaseComponent } from '../../../../../src/lib/ui_framework/component/base_component.js'
import { ComponentSlot } from '../../../../../src/lib/ui_framework/component/slots/component_slot.js'
import { ArgumentError } from '../../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../../src/lib/ui_framework/index.js'

class Tooltip extends BaseComponent {
  static {
    this.identifier = 'yo-common--tooltip'
    this.value('type', StimulusValueTypes.String, { default: 'description' })
    this.rendersOne('default')
    this.actions({ show: 'mouseenter' })
  }

  static template () {
    return this.slots.default.render()
  }

  show () {}
}

// A menu-like part whose trigger its parent's template adds.
class Picker extends BaseComponent {
  static {
    this.identifier = 'yo-common--picker'
    this.value('align', StimulusValueTypes.String, { default: 'start' })
    this.rendersOne('trigger', { required: true })
  }

  static template () {
    return this.slots.trigger.render()
  }
}

// Renders what a template would place, and returns the element rendered at the top.
const elementOf = (content) => {
  const container = document.createElement('div')
  render(html`${content}`, container)
  return container.firstElementChild
}

const typeValue = element => element.getAttribute('data-yo-common--tooltip-type-value')

describe('ComponentSlot', () => {
  describe('#hasContent', () => {
    test('is whether the caller passed options', () => {
      expect(new ComponentSlot(Tooltip, { slots: { default: 'Pause' } }).hasContent).toBe(true)
      expect(new ComponentSlot(Tooltip, undefined).hasContent).toBe(false)
    })
  })

  describe('#render', () => {
    const start = { identifier: 'yo-downloads--new-download', method: 'start' }
    const pause = { identifier: 'yo-downloads--new-download', method: 'pause' }

    test('renders its component with the caller\'s options', () => {
      const element = elementOf(new ComponentSlot(Tooltip, { values: { type: 'label' }, slots: { default: 'Pause' } }).render())

      expect(element.dataset.controller).toBe('yo-common--tooltip')
      expect(typeValue(element)).toBe('label')
      expect(element.textContent).toBe('Pause')
    })

    test.each([
      ['text', 'Up to 100 MB'],
      ['a template', html`Up to <strong>100 MB</strong>`]
    ])('takes %s as the component\'s default slot', (_, content) => {
      const element = elementOf(new ComponentSlot(Tooltip, content).render())

      expect(element.dataset.controller).toBe('yo-common--tooltip')
      expect(element.textContent).toBe('Up to 100 MB')
    })

    test('renders the extra options on top of the caller\'s', () => {
      const slot = new ComponentSlot(Tooltip, {
        id: 'hint',
        values: { type: 'label' },
        classes: 'tw:a tw:b',
        aria: { label: 'Help' },
        slots: { default: 'Up to 100 MB' },
        actions: { show: start }
      })
      const element = elementOf(slot.render({
        id: 'button-tooltip',
        classes: { 'tw:a': false, 'tw:c': true },
        aria: { describedby: 'limits' },
        actions: { show: pause }
      }))

      expect(element.id).toBe('button-tooltip')
      expect(element.className).toBe('tw:b tw:c')
      expect(element.getAttribute('aria-label')).toBe('Help')
      expect(element.getAttribute('aria-describedby')).toBe('limits')
      expect(typeValue(element)).toBe('label')
      expect(element.textContent).toBe('Up to 100 MB')
      expect(element.dataset.action).toBe(
        'mouseenter->yo-common--tooltip#show mouseenter->yo-downloads--new-download#start mouseenter->yo-downloads--new-download#pause'
      )
    })

    test('lets the extra options replace a value the caller passed', () => {
      const slot = new ComponentSlot(Tooltip, { values: { type: 'label' } })

      expect(typeValue(elementOf(slot.render({ values: { type: 'description' } })))).toBe('description')
    })

    test('completes the caller\'s options, such as a required part its component refuses without', () => {
      const element = elementOf(new ComponentSlot(Picker, { values: { align: 'end' } }).render({ slots: { trigger: 'Actions' } }))

      expect(element.dataset.controller).toBe('yo-common--picker')
      expect(element.textContent).toBe('Actions')
    })

    test('works on the text shorthand', () => {
      const element = elementOf(new ComponentSlot(Tooltip, 'Up to 100 MB').render({ id: 'hint' }))

      expect(element.id).toBe('hint')
      expect(element.textContent).toBe('Up to 100 MB')
    })

    test('is lit\'s nothing when empty', () => {
      expect(new ComponentSlot(Tooltip, undefined).render({ id: 'hint' })).toBe(nothing)
    })

    test.each([
      ['options the component refuses', { colour: 'red' }],
      ['options missing a part the component requires, with the extra ones', { values: { align: 'end' } }]
    ])('refuses %s', (_, options) => {
      expect(() => new ComponentSlot(Picker, options).render({ id: 'actions' })).toThrow(ArgumentError)
    })
  })
})
