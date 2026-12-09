/**
 * @jest-environment jsdom
 */
import { SpinnerComponent } from '../../../../src/lib/ui_framework/components/spinner_component.js'
import { mount } from '../../../support/components.js'

const RING = ['tw:inline-block', 'tw:shrink-0', 'tw:rounded-full', 'tw:border-2', 'tw:border-track', 'tw:border-t-current', 'tw:animate-spin']
const DELAY = ['tw:transition-opacity', 'tw:duration-0', 'tw:starting:opacity-0']

describe('Spinner', () => {
  describe('.render', () => {
    test('renders a decorative span with the ring classes and no role', async () => {
      const { element } = await mount(SpinnerComponent)

      expect(element.localName).toBe('span')
      expect([...element.classList]).toEqual(expect.arrayContaining([...RING, 'tw:size-4']))
      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('role')).toBe(false)
      expect(element.textContent).toBe('')
    })

    test.each([
      ['small', 'tw:size-2.5'],
      ['large', 'tw:size-6']
    ])('size %s swaps the 16px size for its own', async (size, sizeClass) => {
      const { element } = await mount(SpinnerComponent, { size })

      expect(element.classList).toContain(sizeClass)
      expect(element.classList).not.toContain('tw:size-4')
    })

    test('srText makes it a status with the text visually hidden', async () => {
      const { element } = await mount(SpinnerComponent, { values: { srText: 'Loading your documents' } })
      const text = element.querySelector('span')

      expect(element.getAttribute('role')).toBe('status')
      expect(element.hasAttribute('aria-hidden')).toBe(false)
      expect(text.textContent).toBe('Loading your documents')
      expect(text.classList).toContain('tw:sr-only')
    })

    test('blank srText leaves it decorative', async () => {
      const { element } = await mount(SpinnerComponent, { values: { srText: '  ' } })

      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('role')).toBe(false)
      expect(element.textContent).toBe('')
    })

    test('keeps the arc and the ring in two system colours under forced colours', async () => {
      const { element } = await mount(SpinnerComponent)

      expect([...element.classList]).toEqual(expect.arrayContaining([
        'tw:forced-colors:forced-color-adjust-none', 'tw:forced-colors:border-[color:GrayText]', 'tw:forced-colors:border-t-[color:CanvasText]'
      ]))
    })

    test.each([
      ['short', 'tw:delay-300'],
      ['long', 'tw:delay-1000']
    ])('delay %s starts transparent and appears after its delay', async (delay, delayClass) => {
      const { element } = await mount(SpinnerComponent, { delay })

      expect([...element.classList]).toEqual(expect.arrayContaining([...DELAY, delayClass]))
    })

    test('delay none adds no delay classes', async () => {
      const { element } = await mount(SpinnerComponent, { delay: 'none' })

      expect([...element.classList].filter(name => DELAY.includes(name) || name.startsWith('tw:delay-'))).toEqual([])
    })
  })

  describe('#srTextValue', () => {
    // Stimulus reports value changes from a MutationObserver
    const changed = () => Promise.resolve()

    test('setting it on a live spinner makes it a status with the text', async () => {
      const { element, component } = await mount(SpinnerComponent)
      component.srTextValue = 'Loading your documents'
      await changed()

      expect(element.getAttribute('role')).toBe('status')
      expect(element.hasAttribute('aria-hidden')).toBe(false)
      expect(element.querySelector('.tw\\:sr-only').textContent).toBe('Loading your documents')
    })

    test('clearing it makes the spinner decorative again', async () => {
      const { element, component } = await mount(SpinnerComponent, { values: { srText: 'Loading your documents' } })
      component.srTextValue = ''
      await changed()

      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('role')).toBe(false)
      expect(element.textContent).toBe('')
    })
  })
})
