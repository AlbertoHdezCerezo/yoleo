/**
 * @jest-environment jsdom
 */
import { IconController } from '../../src/components/common/icon_controller.js'
import { mount } from './components.js'

describe('mount', () => {
  test('renders the component in the document as a parent places it', async () => {
    const { element } = await mount(IconController, { values: { name: 'download' } })

    expect(element.isConnected).toBe(true)
    expect(element.dataset.controller).toBe('yo-common--icon')
    expect(element.querySelector('path')).not.toBeNull()
  })

  test('waits until the component has connected', async () => {
    const { element, component } = await mount(IconController, { values: { name: 'download' } })

    expect(component).toBeInstanceOf(IconController)
    expect(component.element).toBe(element)
  })

  test('removes what the previous test mounted', () => {
    expect(document.querySelector('[data-controller="yo-common--icon"]')).toBeNull()
  })
})
