/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { TimelineComponent } from '../../../../src/lib/ui_framework/components/timeline_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const entry = (id) => ({ id, values: { datetime: '2026-12-09T09:32' }, slots: { time: '09:32', icon: { values: { name: 'x' } }, default: `Notice ${id}` } })
const GROUPS = [
  { slots: { heading: 'Today', items: [entry('e1'), entry('e2')] } },
  { slots: { heading: 'Monday 30 November', items: [entry('e3')] } }
]

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('Timeline', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test('refuses any tag but ol', () => {
      expect(errorFrom(() => TimelineComponent.render({ tag: 'ul', slots: { groups: GROUPS } }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders an ol of its groups, in the order given', async () => {
      const { element } = await mount(TimelineComponent, { aria: { label: 'Notices' }, slots: { groups: GROUPS } })
      const groups = [...element.children]

      expect(element.localName).toBe('ol')
      expect(element.getAttribute('aria-label')).toBe('Notices')
      expect(groups.map(group => group.querySelector('h2').textContent.trim())).toEqual(['Today', 'Monday 30 November'])
      groups.forEach(group => expect(group.dataset.controller).toContain('yo-ui--timeline-group'))
    })

    test('with groups, not aria-busy', async () => {
      const { element } = await mount(TimelineComponent, { slots: { groups: GROUPS } })

      expect(element.hasAttribute('aria-busy')).toBe(false)
    })

    test('busy with no groups: aria-busy, and four skeleton entries hidden from screen readers', async () => {
      const { element } = await mount(TimelineComponent, { values: { busy: true }, slots: { groups: [] } })

      expect(element.getAttribute('aria-busy')).toBe('true')
      expect(element.children).toHaveLength(4)
      ;[...element.children].forEach(item => {
        expect(item.getAttribute('aria-hidden')).toBe('true')
        expect(item.querySelectorAll('[data-controller~="yo-ui--skeleton"]')).toHaveLength(3)
      })
    })

    test('busy with groups: the groups, still aria-busy', async () => {
      const { element } = await mount(TimelineComponent, { values: { busy: true }, slots: { groups: GROUPS } })

      expect(element.getAttribute('aria-busy')).toBe('true')
      expect(element.children).toHaveLength(2)
    })

    test('no groups and not busy: nothing inside', async () => {
      const { element } = await mount(TimelineComponent, { slots: { groups: [] } })

      expect(element.children).toHaveLength(0)
    })
  })
})
