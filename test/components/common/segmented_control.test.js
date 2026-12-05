/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Common from '../../../src/components/common/index.js'
import SegmentedControl from '../../../src/components/common/segmented_control_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { allComponents, mount } from '../../support/components.js'

const option = (value, label) => ({ values: { value }, slots: { default: label } })
const APPEARANCES = [option('browser', 'Browser'), option('light', 'Light'), option('dark', 'Dark')]
const APPEARANCE = {
  values: { selected: 'browser' },
  slots: { options: APPEARANCES },
  aria: { labelledby: 'appearance-label' }
}
const BOX = ['tw:inline-flex', 'tw:m-0', 'tw:p-0', 'tw:list-none', 'tw:border', 'tw:border-edge', 'tw:bg-surface', 'tw:shadow-hard']

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const buttonsOf = element => [...element.querySelectorAll('button')]
const currentOf = element => buttonsOf(element).map(button => button.getAttribute('aria-current'))

// Every choose and change event the document sees, as its type and detail.
const events = []
const record = event => events.push([event.type, event.detail])
const EVENTS = ['yo-common--segmented-control-option:choose', 'yo-common--segmented-control:change']
beforeEach(() => EVENTS.forEach(type => document.addEventListener(type, record)))
afterEach(() => {
  EVENTS.forEach(type => document.removeEventListener(type, record))
  events.length = 0
})

// A view that owns the preference, as set-up step 1 will: it applies what the control reports.
const applied = []
class Preferences extends BaseComponent {
  static {
    this.identifier = 'yo-test--appearance-preferences'
    this.value('appearance', StimulusValueTypes.String, { default: 'browser' })
  }

  static template () {
    return html`
      <span id="appearance-label">Appearance</span>
      ${SegmentedControl.render({
        ...APPEARANCE,
        values: { selected: this.appearance },
        actions: { change: this.boundMethodToChildComponent('applyAppearance') }
      })}`
  }

  applyAppearance ({ detail: { value } }) {
    applied.push(value)
    this.appearanceValue = value
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountPreferences = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, await allComponents())
  application.register(Preferences.identifier, Preferences)
  render(Preferences.render(), container)
  await application.start()
  return container.querySelector('ul')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  applied.length = 0
})

describe('SegmentedControl', () => {
  beforeAll(async () => register(new Application(), await allComponents()))

  describe('.render', () => {
    test('renders a named ul with one li and button per option, in order, each with its label', async () => {
      const { element } = await mount(SegmentedControl, APPEARANCE)

      expect(element.localName).toBe('ul')
      expect(element.getAttribute('aria-labelledby')).toBe('appearance-label')
      expect([...element.classList]).toEqual(expect.arrayContaining(BOX))
      expect([...element.children].map(child => child.localName)).toEqual(['li', 'li', 'li'])
      expect([...element.children].map(child => child.dataset.component)).toEqual(Array(3).fill('common--segmented-control-option'))
      expect(buttonsOf(element).map(button => button.getAttribute('type'))).toEqual(['button', 'button', 'button'])
      expect(buttonsOf(element).map(button => button.textContent)).toEqual(['Browser', 'Light', 'Dark'])
    })

    test('only the chosen option is aria-current="true"', async () => {
      const { element } = await mount(SegmentedControl, { ...APPEARANCE, values: { selected: 'light' } })

      expect(currentOf(element)).toEqual(['false', 'true', 'false'])
    })

    test('every button carries the same classes, the ink fill behind aria-current', async () => {
      const { element } = await mount(SegmentedControl, APPEARANCE)
      const [first, ...others] = buttonsOf(element).map(button => button.className)

      others.forEach(classes => expect(classes).toBe(first))
      expect(first.split(' ')).toEqual(expect.arrayContaining(['tw:aria-[current=true]:bg-ink', 'tw:aria-[current=true]:text-on-ink']))
    })

    test('every li carries the joining line behind not-first', async () => {
      const { element } = await mount(SegmentedControl, APPEARANCE)

      ;[...element.children].forEach(item => expect(item.classList).toContain('tw:not-first:border-l'))
    })

    test('can be named with aria-label instead', async () => {
      const { element } = await mount(SegmentedControl, { ...APPEARANCE, aria: { label: 'View' } })

      expect(element.getAttribute('aria-label')).toBe('View')
    })

    test('renders only as a ul', () => {
      expect(() => SegmentedControl.render({ ...APPEARANCE, tag: 'div' })).toThrow(ArgumentError)
    })

    test.each([
      ['one option', [option('light', 'Light')]],
      ['six options', ['a', 'b', 'c', 'd', 'e', 'f'].map(value => option(value, value))]
    ])('with %s, it is refused', (_, options) => {
      const error = errorFrom(() => SegmentedControl.render({ ...APPEARANCE, slots: { options } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--segmented-control')
    })

    test('without options, it is refused', () => {
      const error = errorFrom(() => SegmentedControl.render({ ...APPEARANCE, slots: {} }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--segmented-control')
    })

    test('without aria-labelledby or aria-label, it is refused', () => {
      const error = errorFrom(() => SegmentedControl.render({ ...APPEARANCE, aria: {} }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--segmented-control')
    })

    // The framework renders a typed slot as its component, so the option is the one that refuses them.
    test.each([
      ['text alone, without a value', ['Light', 'Dark']],
      ['another component\'s options', [{ values: { name: 'list' } }, { values: { name: 'file' } }]]
    ])('with %s as options, the option refuses them', (_, options) => {
      const error = errorFrom(() => SegmentedControl.render({ ...APPEARANCE, slots: { options } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--segmented-control-option')
    })
  })

  describe('#choose', () => {
    test('another option moves aria-current at once and dispatches change with its value', async () => {
      const { element, component } = await mount(SegmentedControl, APPEARANCE)

      buttonsOf(element)[2].click()
      await nextTick()

      // change is dispatched while choose bubbles, so the document sees change first
      expect(events).toEqual([
        ['yo-common--segmented-control:change', { value: 'dark' }],
        ['yo-common--segmented-control-option:choose', { value: 'dark' }]
      ])
      expect(component.selectedValue).toBe('dark')
      expect(currentOf(element)).toEqual(['false', 'false', 'true'])
    })

    test('the chosen option dispatches neither choose nor change', async () => {
      const { element } = await mount(SegmentedControl, APPEARANCE)

      buttonsOf(element)[0].click()
      await nextTick()

      expect(events).toEqual([])
      expect(currentOf(element)).toEqual(['true', 'false', 'false'])
    })

    test('focus stays on the pressed button after the re-render', async () => {
      const { element } = await mount(SegmentedControl, APPEARANCE)
      const light = buttonsOf(element)[1]

      light.focus()
      light.click()
      await nextTick()

      expect(buttonsOf(element)[1]).toBe(light)
      expect(document.activeElement).toBe(light)
    })

    test('the caller\'s method gets the value, and its new selected keeps the choice', async () => {
      const element = await mountPreferences()

      buttonsOf(element)[1].click()
      await nextTick()
      buttonsOf(element)[2].click()
      await nextTick()

      expect(applied).toEqual(['light', 'dark'])
      expect(currentOf(element)).toEqual(['false', 'false', 'true'])
    })
  })

  test('is exported by the Common index; its option is not', () => {
    expect(Common.SegmentedControl).toBe(SegmentedControl)
    expect(Object.values(Common).map(component => component.name)).not.toContain('SegmentedControlOption')
  })
})
