/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { DisclosureComponent } from '../../../landing_page/components/disclosure_component.js'

const QUESTION = { id: 'free', slots: { summary: 'Is it free?', default: 'Yes, under its licence.' } }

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

const partsOf = element => {
  const [heading, content] = element.children
  return { heading, button: heading.querySelector('button'), content, icon: heading.querySelector('svg') }
}

// Every toggle the document sees, as its detail.
const toggles = []
const record = ({ detail }) => toggles.push(detail)
beforeEach(() => document.addEventListener('yo-webpage--disclosure:toggle', record))
afterEach(() => {
  document.removeEventListener('yo-webpage--disclosure:toggle', record)
  toggles.length = 0
})

describe('Disclosure', () => {
  describe('.render', () => {
    test('renders a heading holding a button that controls the content after it, closed', async () => {
      const { element } = await mount(DisclosureComponent, QUESTION)
      const { heading, button, content } = partsOf(element)

      expect(element.localName).toBe('div')
      expect(heading.localName).toBe('h3')
      expect(button.getAttribute('type')).toBe('button')
      expect(button.textContent.trim()).toBe('Is it free?')
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-controls')).toBe('free-content')
      expect(content.id).toBe('free-content')
      expect(content.hidden).toBe(true)
      expect(content.textContent).toBe('Yes, under its licence.')
    })

    test('open, the content shows and the button says so', async () => {
      const { element } = await mount(DisclosureComponent, { ...QUESTION, values: { open: true } })
      const { button, content } = partsOf(element)

      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(content.hidden).toBe(false)
    })

    test('the heading takes the level given', async () => {
      const { element } = await mount(DisclosureComponent, { ...QUESTION, values: { level: 2 } })

      expect(partsOf(element).heading.localName).toBe('h2')
    })

    test('large draws the summary in a Heading; medium in a Text inside a plain heading', async () => {
      const large = partsOf((await mount(DisclosureComponent, QUESTION)).element)
      const medium = partsOf((await mount(DisclosureComponent, { ...QUESTION, id: 'menu', size: 'medium' })).element)

      expect(large.heading.dataset.component).toBe('ui--heading')
      expect(medium.heading.dataset.component).toBeUndefined()
      expect(medium.button.querySelector('[data-component="ui--text"]').textContent).toBe('Is it free?')
    })

    test('the trigger is a Button, its icon an Icon hidden from screen readers', async () => {
      const { button, icon } = partsOf((await mount(DisclosureComponent, QUESTION)).element)

      expect(button.dataset.component).toBe('ui--button')
      expect(icon.dataset.component).toBe('ui--icon')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
    })

    test('without an icon, the arrow turns down while open', async () => {
      const closed = partsOf((await mount(DisclosureComponent, QUESTION)).element).icon
      const open = partsOf((await mount(DisclosureComponent, { ...QUESTION, id: 'open', values: { open: true } })).element).icon

      expect(closed.getAttribute('data-yo-ui--icon-name-value')).toBe('arrow-right')
      expect(closed.classList).not.toContain('tw:rotate-90')
      expect(open.classList).toContain('tw:rotate-90')
    })

    test('the caller\'s icon stays still, open or closed', async () => {
      const { icon } = partsOf((await mount(DisclosureComponent, { ...QUESTION, values: { open: true, icon: 'text' } })).element)

      expect(icon.getAttribute('data-yo-ui--icon-name-value')).toBe('text')
      expect(icon.classList).not.toContain('tw:rotate-90')
    })

    test.each([
      ['a level outside 2 to 6', { values: { level: 1 } }],
      ['no summary', { slots: { default: 'Yes.' } }],
      ['no content', { slots: { summary: 'Is it free?' } }]
    ])('with %s, it is refused', (_, args) => {
      const error = errorFrom(() => DisclosureComponent.render({ ...QUESTION, ...args }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-webpage--disclosure')
    })
  })

  describe('#requestToggle', () => {
    test('a press opens it and dispatches toggle with open', async () => {
      const { element, component } = await mount(DisclosureComponent, QUESTION)
      const { button, content } = partsOf(element)

      button.click()
      await nextTick()

      expect(component.openValue).toBe(true)
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(content.hidden).toBe(false)
      expect(toggles).toEqual([{ open: true }])
    })

    test('a press on an open one closes it and dispatches toggle with closed', async () => {
      const { element } = await mount(DisclosureComponent, { ...QUESTION, values: { open: true } })
      const { button, content } = partsOf(element)

      button.click()
      await nextTick()

      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(content.hidden).toBe(true)
      expect(toggles).toEqual([{ open: false }])
    })

    test('focus stays on the button', async () => {
      const { element } = await mount(DisclosureComponent, QUESTION)
      const { button } = partsOf(element)

      button.focus()
      button.click()
      await nextTick()

      expect(document.activeElement).toBe(button)
    })
  })
})
