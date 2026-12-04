/**
 * @jest-environment jsdom
 */
import * as Common from '../../../src/components/common/index.js'
import Counter from '../../../src/components/common/counter_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const DEFAULT_LOOK = ['tw:bg-sunk', 'tw:text-ink', 'tw:border-line']
const MEDIUM_SIZE = ['tw:min-w-5', 'tw:h-5', 'tw:px-1.25', 'tw:text-xs']

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('Counter', () => {
  describe('.render', () => {
    test('renders a span with the default look and the count as its text', async () => {
      const { element } = await mount(Counter, { values: { count: 4 } })

      expect(element.localName).toBe('span')
      expect(element.dataset.variant).toBe('default')
      expect(element.dataset.size).toBe('medium')
      expect([...element.classList]).toEqual(expect.arrayContaining([
        'tw:inline-flex', 'tw:border', 'tw:font-ui', 'tw:tabular-nums', ...DEFAULT_LOOK, ...MEDIUM_SIZE
      ]))
      expect(element.textContent).toBe('4')
    })

    test.each([
      ['primary', ['tw:bg-ink', 'tw:text-on-ink', 'tw:border-ink']],
      ['danger', ['tw:bg-danger', 'tw:text-danger-on', 'tw:border-danger']],
      ['inverse', ['tw:bg-on-ink', 'tw:text-ink', 'tw:border-on-ink']]
    ])('the %s variant swaps the fill, text and line, and only those', async (variant, look) => {
      const { element } = await mount(Counter, { variant, values: { count: 4 } })

      expect(element.dataset.variant).toBe(variant)
      expect([...element.classList]).toEqual(expect.arrayContaining([...look, ...MEDIUM_SIZE]))
      DEFAULT_LOOK.filter(name => !look.includes(name)).forEach(name => expect(element.classList).not.toContain(name))
    })

    test('the small size swaps the size classes', async () => {
      const { element } = await mount(Counter, { size: 'small', values: { count: 4 } })

      expect(element.dataset.size).toBe('small')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:min-w-4', 'tw:h-4', 'tw:px-1', 'tw:text-[10px]', ...DEFAULT_LOOK]))
      MEDIUM_SIZE.forEach(name => expect(element.classList).not.toContain(name))
    })

    test.each([
      [0, '0'],
      [99, '99'],
      [100, '99+']
    ])('a count of %i shows %s', async (count, shown) => {
      const { element } = await mount(Counter, { values: { count } })

      expect(element.textContent).toBe(shown)
    })

    test('with srText, hides the number from screen readers and gives them the words', async () => {
      const { element } = await mount(Counter, { values: { count: 120, srText: '120 unread' } })
      const [number, words] = element.children

      expect(number.getAttribute('aria-hidden')).toBe('true')
      expect(number.textContent).toBe('99+')
      expect(words.classList).toContain('tw:sr-only')
      expect(words.textContent).toBe('120 unread')
    })

    test('without srText, there is no hidden text', async () => {
      const { element } = await mount(Counter, { values: { count: 4 } })

      expect(element.children).toHaveLength(0)
    })

    test.each([
      ['missing', {}],
      ['negative', { count: -1 }],
      ['fractional', { count: 1.5 }]
    ])('a %s count is refused', (_, values) => {
      const error = errorFrom(() => Counter.render({ values }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--counter')
    })

    test('renders only as a span', () => {
      expect(() => Counter.render({ tag: 'button', values: { count: 4 } })).toThrow(ArgumentError)
    })
  })

  describe('#countValue', () => {
    test('a new count renders again', async () => {
      const { element, component } = await mount(Counter, { values: { count: 4 } })

      component.countValue = 120
      await nextTick()

      expect(element.textContent).toBe('99+')
    })

    test('a negative count is reported, and the last count stays', async () => {
      const { element, component } = await mount(Counter, { values: { count: 4 } })
      const reported = []
      component.application.handleError = (error) => reported.push(error)

      component.countValue = -1
      await nextTick()

      expect(reported).toEqual([expect.any(ArgumentError)])
      expect(element.textContent).toBe('4')
    })
  })

  describe('#srTextValue', () => {
    test('new words reach screen readers', async () => {
      const { element, component } = await mount(Counter, { values: { count: 4, srText: '4 running' } })

      component.srTextValue = '5 running'
      await nextTick()

      expect(element.querySelector('.tw\\:sr-only').textContent).toBe('5 running')
    })

    test('clearing them shows the number to screen readers again', async () => {
      const { element, component } = await mount(Counter, { values: { count: 4, srText: '4 running' } })

      component.srTextValue = ''
      await nextTick()

      expect(element.children).toHaveLength(0)
      expect(element.textContent).toBe('4')
    })
  })

  describe('Common index', () => {
    test('exports Counter', () => {
      expect(Common.Counter).toBe(Counter)
    })
  })
})
