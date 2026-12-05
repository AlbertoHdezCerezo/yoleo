/**
 * @jest-environment jsdom
 */
import { html, render } from 'lit-html'
import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { slotsFor } from '../../../../src/lib/ui_framework/component/slots.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

class Tooltip extends BaseComponent {
  static {
    this.identifier = 'yo-common--tooltip'
    this.value('type', StimulusValueTypes.String, { default: 'description' })
    this.rendersOne('default')
    this.actions({ show: 'mouseenter' })
  }

  static template () {
    return this.slots.default
  }

  show () {}
}

class Icon extends BaseComponent {
  static {
    this.identifier = 'yo-common--icon'
    this.value('name', StimulusValueTypes.String)
  }
}

class Button extends BaseComponent {
  static {
    this.identifier = 'yo-common--button'
    this.rendersOne('default')
    this.rendersOne('tooltip', { component: Tooltip })
    this.rendersMany('visuals', { component: Icon })
    this.rendersMany('items')
  }
}

// A menu-like part whose trigger its parent's template adds.
class Picker extends BaseComponent {
  static {
    this.identifier = 'yo-common--picker'
    this.value('align', StimulusValueTypes.String, { default: 'start' })
    this.rendersOne('trigger', { required: true })
  }

  static template () {
    return this.slots.trigger
  }
}

class Toolbar extends BaseComponent {
  static {
    this.identifier = 'yo-common--toolbar'
    this.rendersOne('picker', { component: Picker, completedInTemplate: true })
  }
}

// Renders what a template would place, and returns the elements rendered at the top.
const elementsOf = (content) => {
  const container = document.createElement('div')
  render(html`${content}`, container)
  return [...container.children]
}

const typeValue = element => element.getAttribute('data-yo-common--tooltip-type-value')

describe('slotsFor', () => {
  test('leaves an unfilled rendersOne undefined and an unfilled rendersMany empty', () => {
    expect(slotsFor(Button.definition, {})).toEqual({ default: undefined, tooltip: undefined, visuals: [], items: [] })
  })

  test('gives an untyped slot as the caller passed it', () => {
    const label = html`<strong>Download</strong>`

    expect(slotsFor(Button.definition, { default: label, items: ['One', 'Two'] })).toMatchObject({ default: label, items: ['One', 'Two'] })
  })

  test('renders a typed slot as its component, with the caller\'s options', () => {
    const [tooltip] = elementsOf(slotsFor(Button.definition, { tooltip: { values: { type: 'label' }, slots: { default: 'Pause' } } }).tooltip)

    expect(tooltip.dataset.controller).toBe('yo-common--tooltip')
    expect(typeValue(tooltip)).toBe('label')
    expect(tooltip.textContent).toBe('Pause')
  })

  test.each([
    ['text', 'Up to 100 MB'],
    ['a template', html`Up to <strong>100 MB</strong>`]
  ])('takes %s as a typed slot\'s default slot', (_, content) => {
    const [tooltip] = elementsOf(slotsFor(Button.definition, { tooltip: content }).tooltip)

    expect(tooltip.dataset.controller).toBe('yo-common--tooltip')
    expect(tooltip.textContent).toBe('Up to 100 MB')
  })

  test('renders each part of a typed rendersMany as its component', () => {
    const { visuals } = slotsFor(Button.definition, { visuals: [{ values: { name: 'download' } }, { values: { name: 'check' } }] })

    expect(elementsOf(visuals).map(icon => icon.getAttribute('data-yo-common--icon-name-value'))).toEqual(['download', 'check'])
  })

  test('refuses options the typed slot\'s component refuses', () => {
    expect(() => slotsFor(Button.definition, { tooltip: { colour: 'red' } })).toThrow(ArgumentError)
  })

  test('refuses to place a slot completed in the template as is, naming the parent', () => {
    const { picker } = slotsFor(Toolbar.definition, { picker: { values: { align: 'end' }, slots: { trigger: 'Actions' } } })
    let error
    try {
      elementsOf(picker)
    } catch (raised) {
      error = raised
    }

    expect(error).toBeInstanceOf(ArgumentError)
    expect(error.component).toBe('yo-common--toolbar')
  })

  describe('a typed slot\'s #render', () => {
    const start = { identifier: 'yo-downloads--new-download', method: 'start' }
    const pause = { identifier: 'yo-downloads--new-download', method: 'pause' }

    test('renders its component with extra options on top of the caller\'s', () => {
      const { tooltip } = slotsFor(Button.definition, {
        tooltip: {
          id: 'hint',
          values: { type: 'label' },
          classes: 'tw:a tw:b',
          aria: { label: 'Help' },
          slots: { default: 'Up to 100 MB' },
          actions: { show: start }
        }
      })
      const [element] = elementsOf(tooltip.render({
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
      const { tooltip } = slotsFor(Button.definition, { tooltip: { values: { type: 'label' } } })

      expect(typeValue(elementsOf(tooltip.render({ values: { type: 'description' } }))[0])).toBe('description')
    })

    test('completes the options of a slot completed in the template, such as a required part its component refuses without', () => {
      const { picker } = slotsFor(Toolbar.definition, { picker: { values: { align: 'end' } } })
      const [element] = elementsOf(picker.render({ slots: { trigger: 'Actions' } }))

      expect(element.dataset.controller).toBe('yo-common--picker')
      expect(element.textContent).toBe('Actions')
    })

    test('validates the options of a slot completed in the template whole, with the extra ones', () => {
      const { picker } = slotsFor(Toolbar.definition, { picker: { values: { align: 'end' } } })
      let error
      try {
        picker.render({ id: 'actions' })
      } catch (raised) {
        error = raised
      }

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--picker')
    })

    test('works on the text shorthand', () => {
      const { tooltip } = slotsFor(Button.definition, { tooltip: 'Up to 100 MB' })
      const [element] = elementsOf(tooltip.render({ id: 'hint' }))

      expect(element.id).toBe('hint')
      expect(element.textContent).toBe('Up to 100 MB')
    })
  })
})
