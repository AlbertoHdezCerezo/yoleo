/**
 * @jest-environment jsdom
 */
import { html } from 'lit-html'
import Card from '../../../src/components/common/card_controller.js'
import * as Common from '../../../src/components/common/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const BASE = ['tw:flex', 'tw:flex-col', 'tw:bg-surface', 'tw:text-ink', 'tw:border', 'tw:border-line']
const RULE = ['tw:border-t-2', 'tw:border-t-edge']
const PADDINGS = {
  condensed: ['tw:[--yo-card-pad:12px]', 'tw:[--yo-card-gap:8px]'],
  normal: ['tw:[--yo-card-pad:16px]', 'tw:[--yo-card-gap:12px]'],
  spacious: ['tw:[--yo-card-pad:24px]', 'tw:[--yo-card-gap:16px]']
}
const HEADER = ['tw:flex', 'tw:items-start', 'tw:justify-between', 'tw:gap-4',
  'tw:px-(--yo-card-pad)', 'tw:pt-(--yo-card-pad)', 'tw:pb-(--yo-card-gap)']
const BODY = ['tw:flex', 'tw:flex-col', 'tw:gap-(--yo-card-gap)',
  'tw:px-(--yo-card-pad)', 'tw:pb-(--yo-card-pad)', 'tw:first:pt-(--yo-card-pad)']
const FOOTER = ['tw:flex', 'tw:items-center', 'tw:justify-end', 'tw:gap-3', 'tw:border-t', 'tw:border-line',
  'tw:px-(--yo-card-pad)', 'tw:py-(--yo-card-gap)']

const BODY_TEXT = 'Your pairing is stored on this computer.'

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('Card', () => {
  describe('.render', () => {
    test('renders a div with the base classes and the body, without header or footer', async () => {
      const { element } = await mount(Card, { slots: { default: BODY_TEXT } })

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE, ...PADDINGS.normal]))
      expect(element.dataset.padding).toBe('normal')
      expect(element.dataset.rule).toBe('false')
      expect(element.children).toHaveLength(1)
      expect([...element.firstElementChild.classList]).toEqual(expect.arrayContaining(BODY))
      expect(element.firstElementChild.textContent).toBe(BODY_TEXT)
      expect(element.querySelector('h3')).toBeNull()
      expect(element.hasAttribute('aria-labelledby')).toBe(false)
    })

    test('has no shadow: a container is not clickable', async () => {
      const { element } = await mount(Card, { slots: { default: BODY_TEXT } })

      expect([...element.classList].filter(name => name.includes('shadow'))).toEqual([])
    })

    test('the heading opens a header with an h3 Heading of size xsmall', async () => {
      const { element } = await mount(Card, { slots: { heading: 'Stored data', default: BODY_TEXT } })
      const [header, body] = element.children
      const heading = header.firstElementChild

      expect(element.children).toHaveLength(2)
      expect([...header.classList]).toEqual(expect.arrayContaining(HEADER))
      expect(heading.localName).toBe('h3')
      expect(heading.dataset.component).toBe('common--heading')
      expect(heading.dataset.size).toBe('xsmall')
      expect(heading.textContent).toBe('Stored data')
      expect(body.textContent).toBe(BODY_TEXT)
    })

    test('headingTag sets the heading level', async () => {
      const { element } = await mount(Card, { values: { headingTag: 'h2' }, slots: { heading: 'Stored data', default: BODY_TEXT } })

      expect(element.querySelector('[data-component="common--heading"]').localName).toBe('h2')
    })

    test('headerTrailing sits in the header after the heading', async () => {
      const { element } = await mount(Card, {
        slots: { heading: 'Sites', headerTrailing: html`<span class="trailing">4</span>`, default: BODY_TEXT }
      })
      const [heading, trailing] = element.firstElementChild.children

      expect(heading.localName).toBe('h3')
      expect(trailing.className).toBe('trailing')
    })

    test('the footer sits after the body, over a gray line', async () => {
      const { element } = await mount(Card, { slots: { default: BODY_TEXT, footer: html`<button type="button">Back</button>` } })
      const [body, footer] = element.children

      expect(body.textContent).toBe(BODY_TEXT)
      expect([...footer.classList]).toEqual(expect.arrayContaining(FOOTER))
      expect(footer.querySelector('button').textContent).toBe('Back')
    })

    test.each(Object.keys(PADDINGS))('the %s padding writes data-padding and its two spacing properties', async (padding) => {
      const { element } = await mount(Card, { padding, slots: { default: BODY_TEXT } })
      const others = Object.entries(PADDINGS).filter(([other]) => other !== padding).flatMap(([, classes]) => classes)

      expect(element.dataset.padding).toBe(padding)
      expect([...element.classList]).toEqual(expect.arrayContaining(PADDINGS[padding]))
      others.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('rule adds the 2px ink top edge', async () => {
      const { element } = await mount(Card, { rule: true, slots: { default: BODY_TEXT } })

      expect(element.dataset.rule).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE, ...RULE]))
    })

    test('without rule, there is no top edge', async () => {
      const { element } = await mount(Card, { slots: { default: BODY_TEXT } })

      RULE.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('a section with a heading is named by it, from the generated id', async () => {
      const { element } = await mount(Card, { tag: 'section', slots: { heading: 'Stored data', default: BODY_TEXT } })
      const heading = element.querySelector('h3')

      expect(element.localName).toBe('section')
      expect(element.id).toMatch(/^yo-common--card-\d+$/)
      expect(heading.id).toBe(`${element.id}-heading`)
      expect(element.getAttribute('aria-labelledby')).toBe(heading.id)
    })

    test('a section with a heading is named by it, from the caller\'s id', async () => {
      const { element } = await mount(Card, { tag: 'section', id: 'stored-data', slots: { heading: 'Stored data', default: BODY_TEXT } })

      expect(element.querySelector('h3').id).toBe('stored-data-heading')
      expect(element.getAttribute('aria-labelledby')).toBe('stored-data-heading')
    })

    test('the caller\'s aria-labelledby replaces the heading\'s', async () => {
      const { element } = await mount(Card, {
        tag: 'section',
        aria: { labelledby: 'setup-step-heading' },
        slots: { heading: 'Stored data', default: BODY_TEXT }
      })

      expect(element.getAttribute('aria-labelledby')).toBe('setup-step-heading')
    })

    test('the caller\'s aria-label replaces the heading\'s name', async () => {
      const { element } = await mount(Card, {
        tag: 'section',
        aria: { label: 'Your stored data' },
        slots: { heading: 'Stored data', default: BODY_TEXT }
      })

      expect(element.getAttribute('aria-label')).toBe('Your stored data')
      expect(element.hasAttribute('aria-labelledby')).toBe(false)
    })

    test('a card that is not a section is not named by its heading', async () => {
      const { element } = await mount(Card, { slots: { heading: 'Stored data', default: BODY_TEXT } })

      expect(element.hasAttribute('aria-labelledby')).toBe(false)
    })

    test.each(['article', 'li'])('renders as %s', async (tag) => {
      const { element } = await mount(Card, { tag, slots: { default: BODY_TEXT } })

      expect(element.localName).toBe(tag)
    })

    test.each([
      ['a section with neither a heading nor a name', { tag: 'section', slots: { default: BODY_TEXT } }],
      ['a trailing item without a heading', { slots: { headerTrailing: 'Label', default: BODY_TEXT } }],
      ['a heading level outside h2–h4', { values: { headingTag: 'h1' }, slots: { heading: 'Stored data', default: BODY_TEXT } }],
      ['an empty body', { slots: {} }],
      ['tag a', { tag: 'a', slots: { default: BODY_TEXT } }],
      ['tag button', { tag: 'button', slots: { default: BODY_TEXT } }],
      ['tag span', { tag: 'span', slots: { default: BODY_TEXT } }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => Card.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--card')
    })

    test.each([
      ['aria-label', { label: 'Stored data' }],
      ['aria-labelledby', { labelledby: 'setup-step-heading' }]
    ])('accepts a section named by the caller\'s %s', (_, aria) => {
      expect(() => Card.render({ tag: 'section', aria, slots: { default: BODY_TEXT } })).not.toThrow()
    })
  })

  describe('Common index', () => {
    test('exports Card', () => {
      expect(Common.Card).toBe(Card)
    })
  })
})
