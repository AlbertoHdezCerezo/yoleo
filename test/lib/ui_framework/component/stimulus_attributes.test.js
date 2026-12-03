/**
 * @jest-environment jsdom
 */
import { html } from 'lit-html'
import { Component } from '../../../../src/lib/ui_framework/component/component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { useStimulus } from '../../../support/ui_framework.js'

const chosen = []

class Menu extends Component {
  static {
    this.identifier = 'yo-common--menu'
    this.target('list')
  }

  template () {
    const item = this.htmlTag('button', { stimulus: [this.stimulus.action('click', 'choose'), this.stimulus.param('id', 'd-42')] })
    return html`${this.htmlTag('div', { stimulus: [this.stimulus.target('list')] }).render(item.render('Rename'))}`
  }

  choose ({ params }) { chosen.push(params.id) }
}

describe('ComponentStimulusAttributes', () => {
  const stimulus = useStimulus(Menu)

  beforeEach(() => { chosen.length = 0 })

  test('wires the template to the live controller', async () => {
    const { element, controller } = await stimulus.mount(Menu.render())

    controller.listTarget.querySelector('button').click()

    expect(controller.listTarget.parentElement).toBe(element)
    expect(chosen).toEqual(['d-42'])
  })

  describe('#target', () => {
    test('marks an element as one of the component\'s targets', async () => {
      const { controller } = await stimulus.mount(Menu.render())

      expect(controller.stimulus.target('list').domAttributeName).toBe('data-yo-common--menu-target')
      expect(controller.stimulus.target('list').domAttributeValue).toBe('list')
    })

    test('refuses a target the component does not declare', async () => {
      const { controller } = await stimulus.mount(Menu.render())

      expect(() => controller.stimulus.target('items')).toThrow(ArgumentError)
    })
  })

  describe('#action', () => {
    test('runs one of the component\'s methods on an event', async () => {
      const { controller } = await stimulus.mount(Menu.render())

      expect(controller.stimulus.action('keydown.enter', 'choose').domAttributeValue).toBe('keydown.enter->yo-common--menu#choose')
    })

    test.each([
      ['a method the component does not have', 'click', 'chose'],
      ['a method of the framework', 'click', 'template'],
      ['an invalid event', 'click me', 'choose']
    ])('refuses %s', async (_, event, method) => {
      const { controller } = await stimulus.mount(Menu.render())

      expect(() => controller.stimulus.action(event, method)).toThrow(ArgumentError)
    })
  })

  describe('#param', () => {
    test('writes an action param with the component\'s identifier', async () => {
      const { controller } = await stimulus.mount(Menu.render())
      const param = controller.stimulus.param('downloadId', 'd-42')

      expect(param.domAttributeName).toBe('data-yo-common--menu-download-id-param')
      expect(param.domAttributeValue).toBe('d-42')
    })

    test('refuses an invalid name', async () => {
      const { controller } = await stimulus.mount(Menu.render())

      expect(() => controller.stimulus.param('download id', 'd-42')).toThrow(ArgumentError)
    })
  })
})
