/**
 * @jest-environment jsdom
 */
import Icon from '../../src/components/common/icon_controller.js'
import { allComponents, mount } from './components.js'

describe('allComponents', () => {
  test('finds every controller under src/components/ with its path', async () => {
    const components = await allComponents()

    expect(components).toContainEqual({ path: 'common/icon_controller.js', module: expect.objectContaining({ default: Icon }) })
    expect(components.every(({ path }) => path.endsWith('_controller.js'))).toBe(true)
  })
})

describe('mount', () => {
  test('renders the component in the document as a parent places it', async () => {
    const { element } = await mount(Icon, { values: { name: 'download' } })

    expect(element.isConnected).toBe(true)
    expect(element.dataset.controller).toBe('yo-common--icon')
    expect(element.querySelector('path')).not.toBeNull()
  })

  test('waits until the component has connected', async () => {
    const { element, component } = await mount(Icon, { values: { name: 'download' } })

    expect(component).toBeInstanceOf(Icon)
    expect(component.element).toBe(element)
  })

  test('removes what the previous test mounted', () => {
    expect(document.querySelector('[data-controller="yo-common--icon"]')).toBeNull()
  })
})
