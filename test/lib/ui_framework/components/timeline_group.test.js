/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { TimelineGroupComponent } from '../../../../src/lib/ui_framework/components/timeline_group_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const entry = (id, title) => ({ id, values: { datetime: '2026-12-09T09:32' }, slots: { time: '09:32', icon: { values: { name: 'x' } }, default: title } })
const ITEMS = [entry('e1', 'Couldn’t send “Board minutes”'), entry('e2', '“Recipes” is on your reMarkable')]

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const headingOf = element => element.querySelector('h2')
const entriesOf = element => [...element.querySelector('ol').children]

describe('TimelineGroup', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test('refuses any tag but li', () => {
      expect(errorFrom(() => TimelineGroupComponent.render({ tag: 'div', slots: { heading: 'Today', items: ITEMS } }))).toBeInstanceOf(ArgumentError)
    })

    test('refuses a group without its heading', () => {
      expect(errorFrom(() => TimelineGroupComponent.render({ slots: { items: ITEMS } }))).toBeInstanceOf(ArgumentError)
    })

    test('refuses a group without entries', () => {
      expect(errorFrom(() => TimelineGroupComponent.render({ slots: { heading: 'Today' } }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders an li with an h2 holding an Eyebrow beside the square on the rail', async () => {
      const { element } = await mount(TimelineGroupComponent, { slots: { heading: 'Today', items: ITEMS } })
      const heading = headingOf(element)
      const square = heading.firstElementChild

      expect(element.localName).toBe('li')
      expect(heading.textContent.trim()).toBe('Today')
      expect(heading.querySelector('[data-controller~="yo-ui--eyebrow"]')).not.toBeNull()
      expect(heading.classList).toContain('tw:before:bg-line')
      expect(square.getAttribute('aria-hidden')).toBe('true')
      expect(square.classList).toContain('tw:bg-ink')
    })

    test('the first group\'s rail starts at its square', async () => {
      const { element } = await mount(TimelineGroupComponent, { slots: { heading: 'Today', items: ITEMS } })

      expect(element.classList).toContain('tw:group/day')
      expect(headingOf(element).classList).toContain('tw:group-first/day:before:top-[22px]')
    })

    test('then an ol of its entries, in the order given', async () => {
      const { element } = await mount(TimelineGroupComponent, { slots: { heading: 'Today', items: ITEMS } })

      expect(headingOf(element).nextElementSibling.localName).toBe('ol')
      expect(entriesOf(element).map(item => item.id)).toEqual(['e1', 'e2'])
      entriesOf(element).forEach(item => expect(item.dataset.controller).toContain('yo-ui--timeline-item'))
    })
  })
})
