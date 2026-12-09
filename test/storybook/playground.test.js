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
    return html`${this.count} ${this.label} ${this.slots.default.render()}`
  }
}

class Title extends BaseComponent {
  static {
    this.identifier = 'yo-test--title'
    this.defaultTag('h2', { allowed: ['h2', 'h3'] })
    this.value('text', StimulusValueTypes.String)
  }

  static template () {
    return html`${this.text}`
  }
}

class Mark extends BaseComponent {
  static {
    this.identifier = 'yo-test--mark'
    this.defaultTag('span', { allowed: ['span'] })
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

  test('gives the tag a control when the component may render as more than one', () => {
    const { args, argTypes, render } = playground(Title, { args: { text: 'Sites' } })

    expect(args.tag).toBe('h2')
    expect(argTypes.tag).toEqual({ control: 'inline-radio', options: ['h2', 'h3'], table: { category: 'Element' } })
    expect(render({ ...args, tag: 'h3' }).querySelector('[data-component="test--title"]').localName).toBe('h3')
  })

  test('gives the tag no control when it is the only one allowed', () => {
    const { args, argTypes } = playground(Mark)

    expect(args).not.toHaveProperty('tag')
    expect(argTypes).not.toHaveProperty('tag')
  })

  test('merges an override into the inferred control, keeping what it leaves out', () => {
    const { argTypes } = playground(Badge, { argTypes: { label: { control: 'select', options: ['items', 'files'] } } })

    expect(argTypes.label).toEqual({ control: 'select', options: ['items', 'files'], table: { category: 'Values' } })
    expect(argTypes.count).toEqual({ control: 'number', table: { category: 'Values' } })
  })
})
