/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as NewDownload from '../../../src/app/components/new_download/index.js'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { HeroComponent } from '../../../landing_page/components/hero_component.js'

// Rendering needs the components' identifiers; Stimulus isn't started, as nothing here is pressed.
beforeAll(() => register(new Application(), { Ui, NewDownload, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = () => {
  const container = document.createElement('div')
  document.body.append(container)
  render(HeroComponent.render({ id: 'hero' }), container)
  return container.firstElementChild
}

describe('Hero', () => {
  describe('.render', () => {
    test('renders the page\'s one h1, the headline, in the display size', () => {
      const element = draw()

      const headings = element.querySelectorAll('h1')
      expect(headings).toHaveLength(1)
      expect(headings[0].textContent.trim()).toBe('From a link on the web to your reMarkable in two clicks.')
      expect(headings[0].classList).toContain('tw:md:text-display')
    })

    test('leads to the store band and to the demo', () => {
      const element = draw()

      const links = [...element.querySelectorAll('section:first-child a')]
      expect(links.map(link => [link.textContent.trim(), link.getAttribute('href')])).toEqual([
        ['Add to your browser', '#install'],
        ['See how it works', '#demo']
      ])
    })

    test('holds the guided demo in the section "See how it works" leads to', () => {
      const element = draw()

      const demo = element.querySelector('section#demo')
      expect(demo.getAttribute('aria-label')).toBe('How YoLeo works, step by step')
      expect(demo.querySelector('[data-component="webpage--hero-demo"]')).not.toBeNull()
    })
  })
})
