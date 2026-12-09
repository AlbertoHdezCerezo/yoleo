/**
 * @jest-environment jsdom
 */
import { IconComponent } from '../../src/lib/ui_framework/components/icon_component.js'
import { mount } from './components.js'

describe('mount', () => {
  test('renders the component in the document as a parent places it', async () => {
    const { element } = await mount(IconComponent, { values: { name: 'download' } })

    expect(element.isConnected).toBe(true)
    expect(element.dataset.controller).toBe('yo-ui--icon')
    expect(element.querySelector('path')).not.toBeNull()
  })

  test('waits until the component has connected', async () => {
    const { element, component } = await mount(IconComponent, { values: { name: 'download' } })

    expect(component).toBeInstanceOf(IconComponent)
    expect(component.element).toBe(element)
  })

  test('removes what the previous test mounted', () => {
    expect(document.querySelector('[data-controller="yo-ui--icon"]')).toBeNull()
  })
})
