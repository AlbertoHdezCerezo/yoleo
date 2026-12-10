/**
 * @jest-environment jsdom
 */
import { FeatureItemComponent } from '../../../landing_page/components/feature_item_component.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mountOnPage } from '../../support/landing_page.js'

const ITEM = { id: 'history', values: { number: 2 }, slots: { title: 'A history you can restore', default: 'YoLeo keeps every download.' } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const partsOf = element => {
  const [heading, body] = element.children
  return { heading, button: heading.querySelector('button'), body }
}

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

describe('FeatureItem', () => {
  describe('.render', () => {
    test('renders an h3 holding a Button with the number and the title, controlling the sentence after it', async () => {
      const { element } = await mountOnPage(FeatureItemComponent, ITEM)
      const { heading, button, body } = partsOf(element)

      expect(heading.localName).toBe('h3')
      expect(heading.dataset.component).toBe('ui--heading')
      expect(button.dataset.component).toBe('ui--button')
      expect(button.id).toBe('history-trigger')
      expect(button.textContent.replace(/\s+/g, ' ').trim()).toBe('02 A history you can restore')
      expect(button.getAttribute('aria-controls')).toBe('history-body')
      expect(body.id).toBe('history-body')
      expect(body.textContent.trim()).toBe('YoLeo keeps every download.')
    })

    test('not picked, it is flat, and the sentence is hidden', async () => {
      const { element } = await mountOnPage(FeatureItemComponent, ITEM)
      const { button, body } = partsOf(element)

      expect(element.dataset.selected).toBe('false')
      expect(element.classList).toContain('tw:border-line')
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(body.hidden).toBe(true)
    })

    test('picked, it is raised, and the sentence shows', async () => {
      const { element } = await mountOnPage(FeatureItemComponent, { ...ITEM, selected: true })
      const { button, body } = partsOf(element)

      expect(element.dataset.selected).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:bg-surface', 'tw:border-edge', 'tw:shadow-hard']))
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(body.hidden).toBe(false)
    })

    test.each([
      ['no title', { slots: { default: 'YoLeo keeps every download.' } }],
      ['no sentence', { slots: { title: 'A history you can restore' } }]
    ])('with %s, it is refused', (_, args) => {
      const error = errorFrom(() => FeatureItemComponent.render({ ...ITEM, ...args }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-webpage--feature-item')
    })
  })

  describe('#requestPick', () => {
    test('a press dispatches pick, and changes nothing itself', async () => {
      const { element } = await mountOnPage(FeatureItemComponent, ITEM)
      const picks = []
      element.addEventListener('yo-webpage--feature-item:pick', event => picks.push(event))

      partsOf(element).button.click()
      await nextTick()

      expect(picks).toHaveLength(1)
      expect(partsOf(element).button.getAttribute('aria-expanded')).toBe('false')
    })
  })
})
