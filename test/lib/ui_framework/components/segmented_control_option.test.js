/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { SegmentedControlOptionComponent } from '../../../../src/lib/ui_framework/components/segmented_control_option_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const LIGHT = { values: { value: 'light' }, slots: { default: 'Light' } }
const BUTTON = [
  'tw:inline-flex', 'tw:items-center', 'tw:gap-1.5', 'tw:h-9', 'tw:px-3.5', 'tw:border-0', 'tw:font-ui', 'tw:text-sm',
  'tw:bg-transparent', 'tw:text-ink', 'tw:font-medium', 'tw:focus-visible:outline-2', 'tw:focus-visible:-outline-offset-3',
  'tw:aria-[current=false]:hover:bg-sunk', 'tw:aria-[current=false]:focus-visible:outline-edge',
  'tw:aria-[current=true]:bg-ink', 'tw:aria-[current=true]:text-on-ink', 'tw:aria-[current=true]:font-semibold',
  'tw:aria-[current=true]:focus-visible:outline-on-ink'
]

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const chosen = []
const recordChoose = event => chosen.push(event.detail)
beforeEach(() => document.addEventListener('yo-ui--segmented-control-option:choose', recordChoose))
afterEach(() => {
  document.removeEventListener('yo-ui--segmented-control-option:choose', recordChoose)
  chosen.length = 0
})

describe('SegmentedControlOption', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders an li holding a button with its label', async () => {
      const { element } = await mount(SegmentedControlOptionComponent, LIGHT)
      const button = element.firstElementChild

      expect(element.localName).toBe('li')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:flex', 'tw:border-edge', 'tw:not-first:border-l']))
      expect(element.children).toHaveLength(1)
      expect(button.localName).toBe('button')
      expect(button.getAttribute('type')).toBe('button')
      expect(button.textContent).toBe('Light')
      expect([...button.classList]).toEqual(expect.arrayContaining(BUTTON))
    })

    test.each([
      ['another value', 'dark', 'false'],
      ['its own value', 'light', 'true']
    ])('with %s chosen, its button is aria-current="%s"', async (_, selected, current) => {
      const { element } = await mount(SegmentedControlOptionComponent, { ...LIGHT, values: { value: 'light', selected } })

      expect(element.firstElementChild.getAttribute('aria-current')).toBe(current)
    })

    test('an icon slot renders a hidden Icon before the label', async () => {
      const { element } = await mount(SegmentedControlOptionComponent, { ...LIGHT, slots: { default: 'List', icon: { values: { name: 'list' } } } })
      const [icon, label] = element.firstElementChild.children

      expect(icon.dataset.component).toBe('ui--icon')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect(label.textContent).toBe('List')
    })

    test.each([
      ['no value', { slots: { default: 'Light' } }],
      ['no label', { values: { value: 'light' } }]
    ])('with %s, it is refused', (_, args) => {
      const error = errorFrom(() => SegmentedControlOptionComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--segmented-control-option')
    })

    // The framework renders a typed slot as its component, so the Icon is the one that refuses them.
    test.each([
      ['a name outside the set', { values: { name: 'sun' } }],
      ['another component\'s options', { variant: 'primary', slots: { default: 'List' } }]
    ])('with an icon of %s, the Icon refuses it', (_, icon) => {
      const error = errorFrom(() => SegmentedControlOptionComponent.render({ ...LIGHT, slots: { ...LIGHT.slots, icon } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--icon')
    })
  })

  describe('#requestChoose', () => {
    test('a click on an option not chosen dispatches choose with its value', async () => {
      const { element } = await mount(SegmentedControlOptionComponent, { ...LIGHT, values: { value: 'light', selected: 'dark' } })

      element.firstElementChild.click()
      await nextTick()

      expect(chosen).toEqual([{ value: 'light' }])
    })

    test('a click on the chosen option dispatches nothing', async () => {
      const { element } = await mount(SegmentedControlOptionComponent, { ...LIGHT, values: { value: 'light', selected: 'light' } })

      element.firstElementChild.click()
      await nextTick()

      expect(chosen).toEqual([])
    })
  })
})
