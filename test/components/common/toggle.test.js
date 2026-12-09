/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { ToggleController } from '../../../src/components/common/toggle_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const BASE_LOOK = ['tw:group', 'tw:inline-flex', 'tw:items-center', 'tw:gap-2', 'tw:cursor-pointer', 'tw:font-ui', 'tw:text-xs', 'tw:font-semibold', 'tw:text-ink']
const INACTIVE_LOOK = ['tw:data-[inactive=true]:cursor-not-allowed', 'tw:data-[inactive=true]:text-hint']
const LABELLED = { aria: { labelledby: 'restart-label' } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const trackOf = element => element.lastElementChild
const knobOf = element => trackOf(element).firstElementChild
const wordsOf = element => element.querySelector('[aria-hidden="true"]')

// Every change event the document sees, as its detail.
const changes = []
const recordChange = event => changes.push(event.detail)
beforeEach(() => document.addEventListener('yo-common--toggle:change', recordChange))
afterEach(() => {
  document.removeEventListener('yo-common--toggle:change', recordChange)
  changes.length = 0
})

// A view that owns the setting, as the preferences screen will: it saves what the switch asks for, unless
// the browser refuses it, and renders the switch with the result.
const saved = []
class Preferences extends BaseComponent {
  static {
    this.identifier = 'yo-test--preferences'
    this.value('restart', StimulusValueTypes.Boolean)
    this.value('refused', StimulusValueTypes.Boolean)
    this.value('locked', StimulusValueTypes.Boolean)
  }

  static template () {
    return html`
      <span id="restart-label">Restart interrupted downloads</span>
      ${ToggleController.render({
        inactive: this.locked,
        values: { checked: this.restart, onText: 'On', offText: 'Off' },
        ...LABELLED,
        actions: { change: this.boundMethodToChildComponent('saveRestart') }
      })}`
  }

  saveRestart ({ detail: { checked } }) {
    saved.push(checked)
    if (!this.refusedValue) this.restartValue = checked
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountPreferences = async (values = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Preferences.identifier, Preferences)
  render(Preferences.render({ values }), container)
  await application.start()
  return container.querySelector('[role="switch"]')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  saved.length = 0
})

describe('Toggle', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders an off switch: a button with role switch, named by the caller\'s label', async () => {
      const { element } = await mount(ToggleController, LABELLED)

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
      expect(element.getAttribute('role')).toBe('switch')
      expect(element.getAttribute('aria-checked')).toBe('false')
      expect(element.getAttribute('aria-labelledby')).toBe('restart-label')
      expect(element.dataset.inactive).toBe('false')
      expect(element.hasAttribute('aria-disabled')).toBe(false)
      expect([...element.classList]).toEqual(expect.arrayContaining(BASE_LOOK))
    })

    test('holds a track with a knob inside, each with its fixed classes', async () => {
      const { element } = await mount(ToggleController, LABELLED)

      expect(element.children).toHaveLength(1)
      expect([...trackOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:w-11', 'tw:h-6', 'tw:border', 'tw:bg-surface', 'tw:border-edge',
        'tw:group-data-[inactive=false]:group-aria-checked:bg-ink',
        'tw:group-data-[inactive=true]:bg-page', 'tw:group-data-[inactive=true]:border-line',
        'tw:group-focus-visible:outline'
      ]))
      expect([...knobOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:size-4.5', 'tw:border-9', 'tw:border-transparent', 'tw:group-data-[inactive=true]:forced-colors:border-[color:GrayText]', 'tw:bg-ink-muted', 'tw:motion-reduce:transition-none',
        'tw:group-data-[inactive=false]:group-aria-checked:bg-on-ink', 'tw:group-data-[inactive=true]:bg-line',
        'tw:group-aria-checked:translate-x-5'
      ]))
    })

    test('checked, says so with aria-checked', async () => {
      const { element } = await mount(ToggleController, { ...LABELLED, values: { checked: true } })

      expect(element.getAttribute('aria-checked')).toBe('true')
    })

    test.each([
      [false, 'Off'],
      [true, 'On']
    ])('checked %s shows "%s" before the track, hidden from screen readers', async (checked, words) => {
      const { element } = await mount(ToggleController, { ...LABELLED, values: { checked, onText: 'On', offText: 'Off' } })

      expect(element.firstElementChild).toBe(wordsOf(element))
      expect(wordsOf(element).textContent).toBe(words)
    })

    test('shows no words when the caller gives none', async () => {
      const { element } = await mount(ToggleController, LABELLED)

      expect(wordsOf(element)).toBeNull()
      expect(element.textContent.trim()).toBe('')
    })

    test('inactive, writes its look and aria-disabled, never disabled, and stays focusable', async () => {
      const { element } = await mount(ToggleController, { ...LABELLED, inactive: true })
      element.focus()

      expect(element.dataset.inactive).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(INACTIVE_LOOK))
      expect(element.getAttribute('aria-disabled')).toBe('true')
      expect(element.hasAttribute('disabled')).toBe(false)
      expect(document.activeElement).toBe(element)
    })

    test('without aria-labelledby, it is refused', () => {
      const error = errorFrom(() => ToggleController.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--toggle')
    })

    test.each([
      ['only onText', { onText: 'On' }],
      ['only offText', { offText: 'Off' }]
    ])('with %s, it is refused', (_, values) => {
      const error = errorFrom(() => ToggleController.render({ ...LABELLED, values }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--toggle')
    })

    test('renders only as a button', () => {
      expect(() => ToggleController.render({ ...LABELLED, tag: 'span' })).toThrow(ArgumentError)
    })

    test('the caller rendering it again with a new checked moves it, there and back', async () => {
      const { element } = await mount(ToggleController, LABELLED)
      const container = element.parentElement

      render(ToggleController.render({ ...LABELLED, values: { checked: true } }), container)
      await nextTick()
      expect(element.getAttribute('aria-checked')).toBe('true')

      render(ToggleController.render({ ...LABELLED, values: { checked: false } }), container)
      await nextTick()
      expect(element.getAttribute('aria-checked')).toBe('false')
    })
  })

  describe('#press', () => {
    test('dispatches change asking for the other state, and leaves checked as it is', async () => {
      const { element, component } = await mount(ToggleController, { ...LABELLED, values: { checked: true } })

      element.click()
      await nextTick()

      expect(changes).toEqual([{ checked: false }])
      expect(component.checkedValue).toBe(true)
      expect(element.getAttribute('aria-checked')).toBe('true')
    })

    test('inactive, dispatches nothing', async () => {
      const { element } = await mount(ToggleController, { ...LABELLED, inactive: true })

      element.click()
      await nextTick()

      expect(changes).toEqual([])
    })

    test('the caller\'s method gets the requested state, and the caller\'s new checked turns it on', async () => {
      const element = await mountPreferences()

      element.click()
      await nextTick()

      expect(saved).toEqual([true])
      expect(element.getAttribute('aria-checked')).toBe('true')
      expect(wordsOf(element).textContent).toBe('On')
    })

    test('when the caller can\'t apply the change, the switch stays as it was', async () => {
      const element = await mountPreferences({ refused: true })

      element.click()
      await nextTick()

      expect(saved).toEqual([true])
      expect(element.getAttribute('aria-checked')).toBe('false')
    })

    test('inactive, never reaches the caller\'s method', async () => {
      const element = await mountPreferences({ locked: true })

      element.click()
      await nextTick()

      expect(saved).toEqual([])
      expect(element.getAttribute('aria-checked')).toBe('false')
    })
  })
})
