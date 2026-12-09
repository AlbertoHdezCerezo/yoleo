/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { ListCountBarController } from '../../../src/components/common/list_count_bar_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const LABELS = { countLabel: '5 downloads', selectLabel: 'Select', cancelLabel: 'Cancel' }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentsIn = (element, name) => [...element.querySelectorAll(`[data-controller="yo-common--${name}"]`)]
const buttonOf = element => componentsIn(element, 'button')[0]

// A list's view, as the areas will have: it keeps whether it is selecting, and renders the bar again when it changes.
const calls = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    return html`${ListCountBarController.render({
      id: 'downloads-count',
      selecting: this.selecting,
      values: LABELS,
      actions: {
        select: this.boundMethodToChildComponent('startSelecting'),
        cancel: this.boundMethodToChildComponent('stopSelecting')
      }
    })}`
  }

  startSelecting (event) {
    calls.push(event.type)
    this.selectingValue = true
  }

  stopSelecting (event) {
    calls.push(event.type)
    this.selectingValue = false
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDownloads = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Downloads.identifier, Downloads)
  render(Downloads.render(), container)
  await application.start()
  return document.getElementById('downloads-count')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  calls.length = 0
})

describe('ListCountBar', () => {
  // the validations need the component's identifier, which registering sets
  beforeAll(() => register(new Application(), Components))
  // Stopping a test's application doesn't disconnect its components: a focused button keeps listening. Blurred here,
  // since this block's hooks run before the applications stop.
  afterEach(() => document.activeElement?.blur())

  describe('constructor', () => {
    test('without a count label raises an ArgumentError', () => {
      const error = errorFrom(() => ListCountBarController.render({ values: { ...LABELS, countLabel: '' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-count-bar')
    })

    test.each(['selectLabel', 'cancelLabel'])('with %s alone raises an ArgumentError', (name) => {
      const error = errorFrom(() => ListCountBarController.render({ values: { countLabel: '5 downloads', [name]: LABELS[name] } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-count-bar')
    })

    test('selecting without the button\'s labels raises an ArgumentError', () => {
      const error = errorFrom(() => ListCountBarController.render({ selecting: true, values: { countLabel: '5 downloads' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-count-bar')
    })

    test('renders only as a div', () => {
      expect(() => ListCountBarController.render({ tag: 'section', values: LABELS })).toThrow(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders a div with the strip\'s height, padding and rule, and the count as muted, tabular interface text', async () => {
      const { element } = await mount(ListCountBarController, { values: LABELS })
      const [count] = componentsIn(element, 'text')

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:h-9', 'tw:px-8', 'tw:flex', 'tw:items-center', 'tw:border-b', 'tw:border-line']))
      expect(count.dataset).toMatchObject({ font: 'ui', size: 'mediumSmall', tone: 'muted', tabular: 'true' })
      expect(count.textContent).toBe('5 downloads')
    })

    test('ends with Select, a small invisible button pushed to the end, whose id is the bar\'s with -button', async () => {
      const { element } = await mount(ListCountBarController, { id: 'downloads-count', values: LABELS })
      const button = buttonOf(element)

      expect(button.textContent.trim()).toBe('Select')
      expect(button.dataset).toMatchObject({ variant: 'invisible', size: 'small' })
      expect(button.classList).toContain('tw:ml-auto')
      expect(button.id).toBe('downloads-count-button')
    })

    test('while selecting, the button reads Cancel', async () => {
      const { element } = await mount(ListCountBarController, { selecting: true, values: LABELS })

      expect(element.dataset.selecting).toBe('true')
      expect(buttonOf(element).textContent.trim()).toBe('Cancel')
    })

    test('without the labels, shows the count alone', async () => {
      const { element } = await mount(ListCountBarController, { values: { countLabel: '1 of 12 notices' } })

      expect(componentsIn(element, 'button')).toHaveLength(0)
      expect(element.textContent.trim()).toBe('1 of 12 notices')
    })
  })

  describe('#requestSelect', () => {
    test('Select dispatches select, which reaches the view, and the button, keeping the focus, reads Cancel', async () => {
      const element = await mountDownloads()
      const button = buttonOf(element)
      button.focus()

      button.click()
      await nextTick()

      expect(calls).toEqual(['yo-common--list-count-bar:select'])
      expect(buttonOf(element)).toBe(button)
      expect(button.textContent.trim()).toBe('Cancel')
      expect(document.activeElement).toBe(button)
    })
  })

  describe('#requestCancel', () => {
    test('Cancel dispatches cancel, which reaches the view, and the button reads Select again', async () => {
      const element = await mountDownloads()
      buttonOf(element).click()
      await nextTick()

      buttonOf(element).click()
      await nextTick()

      expect(calls).toEqual(['yo-common--list-count-bar:select', 'yo-common--list-count-bar:cancel'])
      expect(buttonOf(element).textContent.trim()).toBe('Select')
    })
  })
})
