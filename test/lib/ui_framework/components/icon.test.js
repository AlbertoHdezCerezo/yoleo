/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { render } from 'lit-html'
import { IconComponent } from '../../../../src/lib/ui_framework/components/icon_component.js'
import { icons } from '../../../../src/lib/ui_framework/components/icons.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
// What the drawing rules allow inside an icon: stroked shapes only.
const SHAPES = ['path', 'circle', 'rect', 'line', 'polyline']

// The shapes an icon's element draws, without lit's markers.
const shapesOf = element => [...element.children].map(child => child.outerHTML).join('')

// Stimulus reports value changes from a MutationObserver.
const valueChangesReported = () => Promise.resolve()

describe('Icon', () => {
  describe('.render', () => {
    test('draws the named icon in an svg, hidden from screen readers', async () => {
      const { element } = await mount(IconComponent, { values: { name: 'download' } })

      expect(element.localName).toBe('svg')
      expect(element.namespaceURI).toBe(SVG_NAMESPACE)
      expect(shapesOf(element)).toBe(icons.download)
      expect(element.querySelector('path').namespaceURI).toBe(SVG_NAMESPACE)
      expect(element.getAttribute('viewBox')).toBe('0 0 16 16')
      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.getAttribute('focusable')).toBe('false')
      expect(element.hasAttribute('role')).toBe(false)
    })

    test('draws in the text colour, at 16px with a 1.5px stroke by default', async () => {
      const { element } = await mount(IconComponent, { values: { name: 'download' } })

      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:stroke-current', 'tw:fill-none', 'tw:size-4', 'tw:[stroke-width:1.5]']))
      expect(element.dataset.size).toBe('medium')
    })

    test('with a label, is an image named by it', async () => {
      const { element } = await mount(IconComponent, { values: { name: 'alert', label: 'Warning' } })

      expect(element.getAttribute('role')).toBe('img')
      expect(element.getAttribute('aria-label')).toBe('Warning')
      expect(element.hasAttribute('aria-hidden')).toBe(false)
    })

    test('small, draws at 12px with a 1.75px stroke', async () => {
      const { element } = await mount(IconComponent, { size: 'small', values: { name: 'check' } })

      expect(element.classList).toContain('tw:size-3')
      expect(element.classList).toContain('tw:[stroke-width:1.75]')
      expect(element.classList).not.toContain('tw:size-4')
      expect(element.classList).not.toContain('tw:[stroke-width:1.5]')
      expect(element.dataset.size).toBe('small')
    })

    test('large, draws at 20px with a 1.2px stroke', async () => {
      const { element } = await mount(IconComponent, { size: 'large', values: { name: 'list' } })

      expect(element.classList).toContain('tw:size-5')
      expect(element.classList).toContain('tw:[stroke-width:1.2]')
      expect(element.classList).not.toContain('tw:size-4')
      expect(element.classList).not.toContain('tw:[stroke-width:1.5]')
      expect(element.dataset.size).toBe('large')
    })

    test.each([
      ['no name', {}],
      ['an unknown name', { values: { name: 'send-again' } }]
    ])('with %s, raises an ArgumentError naming the component', (_, args) => {
      const rendering = () => render(IconComponent.render(args), document.createElement('div'))

      expect(rendering).toThrow(expect.objectContaining({ constructor: ArgumentError, component: 'yo-ui--icon' }))
    })
  })

  describe('#nameValue', () => {
    test('changed, draws the new icon', async () => {
      const { element, component } = await mount(IconComponent, { values: { name: 'download' } })
      component.nameValue = 'check'
      await valueChangesReported()

      expect(shapesOf(element)).toBe(icons.check)
    })

    test('changed to an unknown name, reports the error and keeps the last icon', async () => {
      const { element, component } = await mount(IconComponent, { values: { name: 'download' } })
      const handleError = jest.spyOn(component.application, 'handleError').mockImplementation(() => {})
      component.nameValue = 'send-again'
      await valueChangesReported()

      expect(handleError).toHaveBeenCalledWith(expect.any(ArgumentError), expect.any(String), expect.anything())
      expect(shapesOf(element)).toBe(icons.download)
    })
  })
})

describe('icons', () => {
  const drawing = markup => {
    const svg = document.createElementNS(SVG_NAMESPACE, 'svg')
    svg.innerHTML = markup
    return svg
  }

  test.each(Object.keys(icons))('%s is drawn with stroked shapes only', name => {
    const elements = [...drawing(icons[name]).querySelectorAll('*')]

    expect(elements.length).toBeGreaterThan(0)
    expect(elements.map(element => element.localName).filter(tag => !SHAPES.includes(tag))).toEqual([])
    expect(elements.filter(element => element.hasAttribute('fill') && element.getAttribute('fill') !== 'none')).toEqual([])
  })
})
