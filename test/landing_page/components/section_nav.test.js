/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { SectionNavComponent } from '../../../landing_page/components/section_nav_component.js'

const sections = [{ id: 'two-clicks', title: 'Two clicks' }, { id: 'next', title: 'What comes next' }]

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (values) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(SectionNavComponent.render({ id: 'sections', values }), container)
  return container.firstElementChild
}

describe('SectionNav', () => {
  describe('.render', () => {
    test('leads to each part in a sidebar and in the phones\' menu, both named by its label', () => {
      const navs = [...draw({ label: 'On this page', sections }).querySelectorAll('nav')]

      expect(navs.map((nav) => nav.getAttribute('aria-label'))).toEqual(['On this page', 'On this page'])
      navs.forEach((nav) => {
        expect([...nav.querySelectorAll('a')].map((link) => [link.textContent.trim(), link.getAttribute('href')]))
          .toEqual([['Two clicks', '#two-clicks'], ['What comes next', '#next']])
      })
    })

    test('opens the phones\' menu from a button that names it', () => {
      const button = draw({ label: 'On this page', sections }).querySelector('button')

      expect(button.textContent.trim()).toBe('On this page')
      expect(button.getAttribute('aria-expanded')).toBe('false')
    })

    test('refuses a page without parts', () => {
      expect(() => draw({ label: 'On this page', sections: [] })).toThrow()
    })
  })
})
