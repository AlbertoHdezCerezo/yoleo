/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { MarkdownContentComponent } from '../../../landing_page/components/markdown_content_component.js'

const body = html`<h2>Two clicks</h2><p>YoLeo puts a mark next to <code>a link</code>.</p><ul><li>a folder per website</li></ul>`

// a fresh element each time: lit keeps what it rendered into an element
const renderMarkdownContent = (args) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(MarkdownContentComponent.render(args), container)
  return container.firstElementChild
}

// the components' identifiers, which rendering them needs
beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

describe('MarkdownContent', () => {
  describe('.render', () => {
    test('renders a div in the content font at a reading width, around the text it holds', () => {
      const element = renderMarkdownContent({ slots: { default: body } })

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:font-content', 'tw:max-w-[760px]', 'tw:text-[19px]', 'tw:leading-8']))
      expect([...element.children].map(child => child.localName)).toEqual(['h2', 'p', 'ul'])
      expect(element.querySelector('code').textContent).toBe('a link')
    })

    test('styles the elements inside it, which carry no classes of their own', () => {
      const element = renderMarkdownContent({ slots: { default: body } })

      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:[&_h2]:text-[28px]', 'tw:[&_ul]:list-disc', 'tw:[&_code]:bg-sunk']))
      expect(element.querySelector('h2').className).toBe('')
    })

    test('lets the caller switch a class off', () => {
      const element = renderMarkdownContent({ classes: { 'tw:max-w-[760px]': false }, slots: { default: body } })

      expect(element.classList).not.toContain('tw:max-w-[760px]')
      expect(element.classList).toContain('tw:font-content')
    })

    test('refuses the span tag', () => {
      expect(() => renderMarkdownContent({ tag: 'span', slots: { default: body } })).toThrow(ArgumentError)
    })

    test('refuses a missing default slot', () => {
      expect(() => renderMarkdownContent()).toThrow(ArgumentError)
    })
  })
})
