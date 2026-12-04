/**
 * @jest-environment jsdom
 */
import { html } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { BaseComponent, StimulusValueTypes } from '../../src/lib/ui_framework/index.js'

class Badge extends BaseComponent {
  static {
    this.identifier = 'yo-test--badge'
    this.variants('tone', { plain: 'tw:bg-sunk', strong: 'tw:bg-ink' }, { default: 'plain' })
    this.variants('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
    this.value('count', StimulusValueTypes.Number)
    this.value('label', StimulusValueTypes.String, { default: 'items' })
    this.value('unit', StimulusValueTypes.String, { default: 'mb', in: ['kb', 'mb'] })
    this.rendersOne('default')
  }

  static template () {
    return html`${this.count} ${this.label} ${this.slots.default}`
  }
}

describe('playground', () => {
  test('starts every variant and value from its default, unless args says otherwise', () => {
    const { args } = playground(Badge, { args: { count: 4, slots: { default: 'more' } } })

    expect(args).toEqual({ tone: 'plain', busy: false, count: 4, label: 'items', unit: 'mb', slots: { default: 'more' } })
  })

  test('gives each variant and value the control of its kind', () => {
    const { argTypes } = playground(Badge)

    expect(argTypes).toEqual({
      tone: { control: 'inline-radio', options: ['plain', 'strong'], table: { category: 'Variants' } },
      busy: { control: 'boolean', table: { category: 'Variants' } },
      count: { control: 'number', table: { category: 'Values' } },
      label: { control: 'text', table: { category: 'Values' } },
      unit: { control: 'select', options: ['kb', 'mb'], table: { category: 'Values' } }
    })
  })

  test('renders the component with the variants by name, the values as values and the rest as passed', () => {
    const { args, render } = playground(Badge, { args: { count: 4, slots: { default: 'more' } } })

    const element = render({ ...args, tone: 'strong', label: 'files' }).querySelector('[data-component="test--badge"]')

    expect(element.dataset.tone).toBe('strong')
    expect(element.getAttribute('data-yo-test--badge-count-value')).toBe('4')
    expect(element.textContent).toBe('4 files more')
  })

  test('shows the component in the frame given', () => {
    const frame = (component, { tone }) => html`<div class="frame" data-for=${tone}>${component}</div>`
    const { args, render } = playground(Badge, { frame })

    const container = render(args)

    expect(container.querySelector('.frame').dataset.for).toBe('plain')
    expect(container.querySelector('.frame [data-component="test--badge"]')).not.toBeNull()
  })
})
