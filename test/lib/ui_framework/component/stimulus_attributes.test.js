/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, render } from 'lit-html'
import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { ComponentStimulusAttributes, boundMethodOf } from '../../../../src/lib/ui_framework/component/stimulus_attributes.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'

const chosen = []

class Menu extends BaseComponent {
  static {
    this.identifier = 'yo-common--menu'
    this.target('list')
  }

  static template () {
    const item = this.htmlTag('button', { stimulus: [this.stimulus.action('click', 'choose'), this.stimulus.param('id', 'd-42')] })
    return this.htmlTag('ul', { stimulus: [this.stimulus.target('list')] }).render(html`<li>${item.render('Rename')}</li>`)
  }

  choose ({ params }) { chosen.push(params.id) }
}

const menu = () => new ComponentStimulusAttributes(Menu.identifier, Menu.definition)

describe('ComponentStimulusAttributes', () => {
  describe('#target', () => {
    test('marks an element as one of the component\'s targets', () => {
      const target = menu().target('list')

      expect(target.domAttributeName).toBe('data-yo-common--menu-target')
      expect(target.domAttributeValue).toBe('list')
    })

    test('refuses a target the component does not declare', () => {
      expect(() => menu().target('items')).toThrow(ArgumentError)
    })
  })

  describe('#action', () => {
    test('runs one of the component\'s methods on an event', () => {
      expect(menu().action('keydown.enter', 'choose').domAttributeValue).toBe('keydown.enter->yo-common--menu#choose')
    })

    test('listens on a global target, with Stimulus options', () => {
      expect(menu().action('scroll', 'choose', { target: 'window', options: ['capture'] }).domAttributeValue)
        .toBe('scroll@window->yo-common--menu#choose:capture')
    })

    test.each([
      ['a method the component does not have', 'click', 'chose'],
      ['a method of the framework', 'click', 'connect'],
      ['an invalid event', 'click me', 'choose']
    ])('refuses %s', (_, event, method) => {
      expect(() => menu().action(event, method)).toThrow(ArgumentError)
    })

    test.each([
      ['an unknown global target', { target: 'body' }],
      ['an unknown option', { options: ['later'] }]
    ])('refuses %s', (_, listening) => {
      expect(() => menu().action('scroll', 'choose', listening)).toThrow(ArgumentError)
    })
  })

  describe('#param', () => {
    test('writes an action param with the component\'s identifier', () => {
      const param = menu().param('downloadId', 'd-42')

      expect(param.domAttributeName).toBe('data-yo-common--menu-download-id-param')
      expect(param.domAttributeValue).toBe('d-42')
    })

    test('refuses an invalid name', () => {
      expect(() => menu().param('download id', 'd-42')).toThrow(ArgumentError)
    })
  })

  describe('with Stimulus', () => {
    let container
    let application

    beforeEach(() => {
      chosen.length = 0
      container = document.createElement('div')
      document.body.append(container)
      application = Application.start(container)
      application.register(Menu.identifier, Menu)
    })

    afterEach(() => {
      application.stop()
      container.remove()
    })

    test('wires the template to the live component: its target, its action and the action\'s param', async () => {
      render(Menu.render(), container)
      await new Promise(resolve => setTimeout(resolve, 0))
      const controller = application.getControllerForElementAndIdentifier(container.firstElementChild, Menu.identifier)

      controller.listTarget.querySelector('button').click()

      expect(controller.listTarget.localName).toBe('ul')
      expect(chosen).toEqual(['d-42'])
    })
  })
})

describe('boundMethodOf', () => {
  test('names one of the component\'s methods with its identifier', () => {
    expect(boundMethodOf(Menu, 'choose')).toEqual({ identifier: 'yo-common--menu', method: 'choose' })
  })

  test.each(['chose', 'connect', 'constructor', 'identifier'])('refuses %j, which is not a method of the component', (name) => {
    expect(() => boundMethodOf(Menu, name)).toThrow(ArgumentError)
  })
})
