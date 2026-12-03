/**
 * @jest-environment jsdom
 */
import { html } from 'lit-html'
import { Component } from '../../../../src/lib/ui_framework/component/component.js'
import { slotsFor } from '../../../../src/lib/ui_framework/component/slots.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { renderInto } from '../../../support/ui_framework.js'

class Tooltip extends Component {
  static {
    this.identifier = 'yo-common--tooltip'
    this.value('type', StimulusValueTypes.String, { default: 'description' })
    this.rendersOne('default')
    this.actions({ show: 'mouseenter' })
  }

  show () {}
}

class Icon extends Component {
  static {
    this.identifier = 'yo-common--icon'
    this.value('name', StimulusValueTypes.String)
  }
}

class Button extends Component {
  static {
    this.identifier = 'yo-common--button'
    this.rendersOne('default')
    this.rendersOne('tooltip', { component: Tooltip })
    this.rendersMany('visuals', { component: Icon })
    this.rendersMany('items')
  }
}

const valuesOf = element => element.yoRenderArguments

describe('slotsFor', () => {
  test('leaves an unfilled rendersOne undefined and an unfilled rendersMany empty', () => {
    expect(slotsFor(Button.definition, {})).toEqual({ default: undefined, tooltip: undefined, visuals: [], items: [] })
  })

  test('gives an untyped slot as the caller passed it', () => {
    const label = html`<strong>Download</strong>`

    expect(slotsFor(Button.definition, { default: label, items: ['One', 'Two'] })).toMatchObject({ default: label, items: ['One', 'Two'] })
  })

  test('renders a typed slot as its component, with the caller\'s options', () => {
    const element = renderInto(html`${slotsFor(Button.definition, { tooltip: { values: { type: 'label' }, slots: { default: 'Pause' } } }).tooltip}`)

    expect(element.dataset.controller).toBe('yo-common--tooltip')
    expect(valuesOf(element)).toEqual({ values: { type: 'label' }, slots: { default: 'Pause' } })
  })

  test.each([
    ['text', 'Up to 100 MB'],
    ['a template', html`Up to <strong>100 MB</strong>`]
  ])('takes %s as a typed slot\'s default slot', (_, content) => {
    const element = renderInto(html`${slotsFor(Button.definition, { tooltip: content }).tooltip}`)

    expect(valuesOf(element)).toEqual({ slots: { default: content } })
  })

  test('renders each part of a typed rendersMany', () => {
    const { visuals } = slotsFor(Button.definition, { visuals: [{ values: { name: 'download' } }, { values: { name: 'check' } }] })
    const container = document.createElement('div')
    renderInto(html`${visuals}`, container)

    expect([...container.children].map(element => element.getAttribute('data-yo-common--icon-name-value'))).toEqual(['download', 'check'])
  })

  test('refuses options the typed slot\'s component refuses', () => {
    expect(() => slotsFor(Button.definition, { tooltip: { colour: 'red' } })).toThrow(ArgumentError)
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
      const element = renderInto(tooltip.render({
        id: 'button-tooltip',
        classes: { 'tw:a': false, 'tw:c': true },
        aria: { describedby: 'limits' },
        actions: { show: pause }
      }))

      expect(element.id).toBe('button-tooltip')
      expect(element.className).toBe('tw:b tw:c')
      expect(element.getAttribute('aria-label')).toBe('Help')
      expect(element.getAttribute('aria-describedby')).toBe('limits')
      expect(element.getAttribute('data-yo-common--tooltip-type-value')).toBe('label')
      expect(valuesOf(element).slots).toEqual({ default: 'Up to 100 MB' })
      expect(element.dataset.action).toBe(
        'mouseenter->yo-common--tooltip#show mouseenter->yo-downloads--new-download#start mouseenter->yo-downloads--new-download#pause'
      )
    })

    test('lets the extra options replace a value the caller passed', () => {
      const { tooltip } = slotsFor(Button.definition, { tooltip: { values: { type: 'label' } } })

      expect(renderInto(tooltip.render({ values: { type: 'description' } })).getAttribute('data-yo-common--tooltip-type-value')).toBe('description')
    })

    test('works on the text shorthand', () => {
      const { tooltip } = slotsFor(Button.definition, { tooltip: 'Up to 100 MB' })

      expect(valuesOf(renderInto(tooltip.render({ id: 'hint' })))).toMatchObject({ id: 'hint', slots: { default: 'Up to 100 MB' } })
    })
  })
})
