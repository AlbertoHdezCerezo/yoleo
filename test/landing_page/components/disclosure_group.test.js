/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { DisclosureGroupComponent } from '../../../landing_page/components/disclosure_group_component.js'

const question = (summary, answer) => ({ slots: { summary, default: answer } })
const QUESTIONS = {
  slots: {
    items: [
      question('What is YoLeo?', 'A browser extension.'),
      question('Is it free?', 'Yes.'),
      question('Who makes it?', 'One person.')
    ]
  }
}

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

/** @type {Application[]} what each mount() started, stopped after each test */
const applications = []

// The test's own mount: test/support/components.js registers the extension's components, not the landing page's.
const mount = async (Component, args) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  applications.push(application)
  register(application, { Ui, Webpage })
  render(Component.render(args), container)
  await application.start()
  const element = container.firstElementChild
  return { element, component: application.getControllerForElementAndIdentifier(element, Component.identifier) }
}

afterEach(() => {
  applications.splice(0).forEach((application) => application.stop())
  document.body.replaceChildren()
})

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const buttonsOf = element => [...element.querySelectorAll('button')]
const expandedOf = element => buttonsOf(element).map(button => button.getAttribute('aria-expanded'))

describe('DisclosureGroup', () => {
  describe('.render', () => {
    test('renders a Disclosure per item, in order, all closed', async () => {
      const { element } = await mount(DisclosureGroupComponent, QUESTIONS)

      expect([...element.children].map(child => child.dataset.component)).toEqual(Array(3).fill('webpage--disclosure'))
      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['What is YoLeo?', 'Is it free?', 'Who makes it?'])
      expect(expandedOf(element)).toEqual(['false', 'false', 'false'])
    })

    test('opens the item at opened, and only that one', async () => {
      const { element } = await mount(DisclosureGroupComponent, { ...QUESTIONS, values: { opened: 1 } })

      expect(expandedOf(element)).toEqual(['false', 'true', 'false'])
    })

    test.each([
      ['an opened past the last item', { values: { opened: 3 } }],
      ['an opened below -1', { values: { opened: -2 } }],
      ['no items', { slots: {} }]
    ])('with %s, it is refused', (_, args) => {
      const error = errorFrom(() => DisclosureGroupComponent.render({ ...QUESTIONS, ...args }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-webpage--disclosure-group')
    })
  })

  describe('#choose', () => {
    test('opening one closes the one that was open', async () => {
      const { element, component } = await mount(DisclosureGroupComponent, { ...QUESTIONS, values: { opened: 0 } })

      buttonsOf(element)[2].click()
      await nextTick()

      expect(component.openedValue).toBe(2)
      expect(expandedOf(element)).toEqual(['false', 'false', 'true'])
      expect([...element.querySelectorAll('[id$="-content"]')].map(content => content.hidden)).toEqual([true, true, false])
    })

    test('closing the open one leaves none open', async () => {
      const { element, component } = await mount(DisclosureGroupComponent, { ...QUESTIONS, values: { opened: 1 } })

      buttonsOf(element)[1].click()
      await nextTick()

      expect(component.openedValue).toBe(-1)
      expect(expandedOf(element)).toEqual(['false', 'false', 'false'])
    })
  })
})
