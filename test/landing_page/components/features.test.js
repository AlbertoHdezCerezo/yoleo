/**
 * @jest-environment jsdom
 */
import { FeaturesComponent } from '../../../landing_page/components/features_component.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mountOnPage, prefersReducedMotion } from '../../support/landing_page.js'

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const itemsOf = element => [...element.querySelectorAll('[data-component="webpage--feature-item"]')]
const triggerOf = (element, index) => element.querySelector(`#features-feature-${index}-trigger`)
const demoOf = element => element.querySelector('[data-component="webpage--feature-demo"]')
const expandedOf = element => itemsOf(element).map(item => item.querySelector('button').getAttribute('aria-expanded'))

const press = async (key) => {
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await nextTick()
}

// the demos would otherwise play on while a test looks at them
beforeEach(() => prefersReducedMotion(true))

describe('Features', () => {
  describe('.render', () => {
    test('renders a section named by its heading, with the four features and a demo', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })
      const heading = element.querySelector('h2')

      expect(element.localName).toBe('section')
      expect(element.id).toBe('features')
      expect(element.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(heading.textContent.trim()).toBe('Built for reading, not for filing.')
      expect(itemsOf(element).map(item => item.querySelector('h3').textContent.replace(/\s+/g, ' ').trim())).toEqual([
        '01 Download straight to your reMarkable',
        '02 A history you can restore',
        '03 Your downloads stay private',
        '04 And more on the way'
      ])
      expect(demoOf(element)).not.toBeNull()
    })

    test('the first feature is picked at the start, and its demo shown', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })

      expect(expandedOf(element)).toEqual(['true', 'false', 'false', 'false'])
      expect(demoOf(element).dataset.demo).toBe('download')
    })

    test('the picked feature given is picked, and the demo comes after it on phones', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features', values: { selected: 2 } })

      expect(expandedOf(element)).toEqual(['false', 'false', 'true', 'false'])
      expect(demoOf(element).dataset.demo).toBe('privacy')
      expect(itemsOf(element)[2].classList).toContain('tw:order-4')
      expect(demoOf(element).classList).toContain('tw:max-md:order-5')
    })

    test('a feature that is not there is refused', () => {
      expect(() => FeaturesComponent.render({ id: 'features', values: { selected: 4 } })).toThrow(ArgumentError)
    })
  })

  describe('#select', () => {
    test('pressing a feature picks it alone, and shows its demo', async () => {
      const { element, component } = await mountOnPage(FeaturesComponent, { id: 'features' })

      triggerOf(element, 1).click()
      await nextTick()

      expect(component.selectedValue).toBe(1)
      expect(expandedOf(element)).toEqual(['false', 'true', 'false', 'false'])
      expect(demoOf(element).dataset.demo).toBe('history')
      expect(demoOf(element).classList).toContain('tw:max-md:order-3')
    })

    test('pressing the picked feature keeps it picked', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })

      triggerOf(element, 0).click()
      await nextTick()

      expect(expandedOf(element)).toEqual(['true', 'false', 'false', 'false'])
    })
  })

  describe('#move', () => {
    test('the arrow keys move the focus to the next and previous feature, round the ends, without picking', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })
      triggerOf(element, 0).focus()

      await press('ArrowDown')
      expect(document.activeElement).toBe(triggerOf(element, 1))
      await press('ArrowRight')
      expect(document.activeElement).toBe(triggerOf(element, 2))
      await press('ArrowUp')
      await press('ArrowLeft')
      await press('ArrowUp')
      expect(document.activeElement).toBe(triggerOf(element, 3))
      expect(expandedOf(element)).toEqual(['true', 'false', 'false', 'false'])
    })

    test('Home and End move the focus to the first and last feature', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })
      triggerOf(element, 1).focus()

      await press('End')
      expect(document.activeElement).toBe(triggerOf(element, 3))
      await press('Home')
      expect(document.activeElement).toBe(triggerOf(element, 0))
    })

    test('other keys leave the focus where it is', async () => {
      const { element } = await mountOnPage(FeaturesComponent, { id: 'features' })
      triggerOf(element, 1).focus()

      await press('a')
      expect(document.activeElement).toBe(triggerOf(element, 1))
    })
  })
})
