/**
 * @jest-environment jsdom
 */
import Greeting from '../../../src/components/examples/greeting_controller.js'
import { mount } from '../../support/components.js'

describe('Greeting', () => {
  test('greets the reader by default', async () => {
    const { element } = await mount(Greeting)

    expect(element.localName).toBe('p')
    expect(element.textContent).toBe('Hello, reader!')
  })

  test('greets the name it is given', async () => {
    const { element } = await mount(Greeting, { values: { name: 'Ada' } })

    expect(element.textContent).toBe('Hello, Ada!')
  })

  test('greets again when its name changes', async () => {
    const { element, component } = await mount(Greeting)
    component.nameValue = 'Ada'
    await Promise.resolve() // Stimulus reports value changes from a MutationObserver

    expect(element.textContent).toBe('Hello, Ada!')
  })
})
