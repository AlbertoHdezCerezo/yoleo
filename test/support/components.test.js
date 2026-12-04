/**
 * @jest-environment jsdom
 */
import Greeting from '../../src/components/examples/greeting_controller.js'
import { allComponents, mount } from './components.js'

describe('allComponents', () => {
  test('finds every controller under src/components/ with its path', async () => {
    const components = await allComponents()

    expect(components).toContainEqual({ path: 'examples/greeting_controller.js', module: expect.objectContaining({ default: Greeting }) })
    expect(components.every(({ path }) => path.endsWith('_controller.js'))).toBe(true)
  })
})

describe('mount', () => {
  test('renders the component in the document as a parent places it', async () => {
    const { element } = await mount(Greeting, { values: { name: 'Ada' } })

    expect(element.isConnected).toBe(true)
    expect(element.dataset.controller).toBe('yo-examples--greeting')
    expect(element.textContent).toBe('Hello, Ada!')
  })

  test('waits until the component has connected', async () => {
    const { element, component } = await mount(Greeting)

    expect(component).toBeInstanceOf(Greeting)
    expect(component.element).toBe(element)
  })

  test('removes what the previous test mounted', () => {
    expect(document.querySelector('[data-controller="yo-examples--greeting"]')).toBeNull()
  })
})
