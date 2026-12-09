/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { SelectComponent } from '../../../../src/lib/ui_framework/components/select_component.js'
import { BOX, SIZE, STATES } from '../../../../src/lib/ui_framework/components/text_input_component.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const LANGUAGES = [
  { values: { value: 'en', lang: 'en' }, slots: { default: 'English' } },
  { values: { value: 'de', lang: 'de' }, slots: { default: 'Deutsch' } },
  { values: { value: 'fr', lang: 'fr' }, slots: { default: 'Français' } },
  { values: { value: 'es', lang: 'es' }, slots: { default: 'Español' } }
]
const LANGUAGE = { values: { label: 'Language' }, slots: { options: LANGUAGES } }
const RIGHT_PADDINGS = [
  'tw:pr-3', 'tw:data-[trailing=true]:pr-10',
  'tw:group-data-[size=small]/text-input:not-data-[trailing=true]:pr-2.5',
  'tw:group-data-[size=large]/text-input:not-data-[trailing=true]:pr-3.5'
]

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const classesOf = classes => classes.split(' ')
const selectOf = element => element.querySelector('select')
const optionsOf = element => [...element.querySelectorAll('option')]
const chevronOf = element => element.querySelector('svg')

// Set-up step 1 (PairW1), as its view will be: it records the language the select's change reports.
const applied = []
class LanguageStep extends BaseComponent {
  static {
    this.identifier = 'yo-test--language-step'
  }

  static template () {
    return SelectComponent.render({ ...LANGUAGE, values: { label: 'Language', value: 'en' }, actions: { change: this.boundMethodToChildComponent('applyLanguage') } })
  }

  applyLanguage (event) { applied.push(event.target.value) }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountLanguageStep = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(LanguageStep.identifier, LanguageStep)
  render(LanguageStep.render(), container)
  await application.start()
  return selectOf(container)
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  applied.length = 0
})

describe('Select', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a div in TextInput\'s group, with the defaults in data attributes', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)

      expect(element.localName).toBe('div')
      expect(element.classList).toContain('tw:group/text-input')
      expect({ ...element.dataset }).toEqual(expect.objectContaining({ size: 'medium', invalid: 'false', inactive: 'false' }))
    })

    test('holds a select with one option per item, in order, and the chevron', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)
      const options = optionsOf(element)

      expect(element.querySelectorAll('select')).toHaveLength(1)
      expect(options.map(option => option.parentElement)).toEqual(LANGUAGES.map(() => selectOf(element)))
      expect(options.map(option => [option.getAttribute('value'), option.getAttribute('lang'), option.textContent]))
        .toEqual([['en', 'en', 'English'], ['de', 'de', 'Deutsch'], ['fr', 'fr', 'Français'], ['es', 'es', 'Español']])
      expect(options.map(option => option.dataset.component)).toEqual(LANGUAGES.map(() => 'ui--select-option'))
      expect(chevronOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(chevronOf(element).classList).toContain('tw:absolute')
      expect(chevronOf(element).classList).toContain('tw:pointer-events-none')
    })

    test('the chosen option is selected, and is the select\'s value', async () => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, values: { label: 'Language', value: 'fr' } })

      expect(optionsOf(element).map(option => option.hasAttribute('selected'))).toEqual([false, false, true, false])
      expect(selectOf(element).value).toBe('fr')
    })

    test('without a value, the first option is chosen', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)

      expect(optionsOf(element).some(option => option.hasAttribute('selected'))).toBe(false)
      expect(selectOf(element).value).toBe('en')
    })

    test('the select is drawn as TextInput\'s box, with room for the chevron instead of its right padding', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)
      const select = selectOf(element)

      ;[BOX, SIZE, STATES, 'tw:pr-9 tw:cursor-pointer'].flatMap(classesOf)
        .forEach(name => expect(select.classList).toContain(name))
      RIGHT_PADDINGS.forEach(name => expect(select.classList).not.toContain(name))
    })

    test.each(['small', 'medium', 'large'])('%s sets data-size', async (size) => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, size })

      expect(element.dataset.size).toBe(size)
    })

    test('label names the select', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)

      expect(selectOf(element).getAttribute('aria-label')).toBe('Language')
    })

    test('inputId, describedby and required tie the select to a label elsewhere', async () => {
      const { element } = await mount(SelectComponent, {
        ...LANGUAGE, values: { inputId: 'language', describedby: 'language-caption', required: true }
      })
      const select = selectOf(element)

      expect(select.id).toBe('language')
      expect(select.getAttribute('aria-describedby')).toBe('language-caption')
      expect(select.getAttribute('aria-required')).toBe('true')
      expect(select.hasAttribute('aria-label')).toBe(false)
    })

    test('without a state, the select has no ARIA state and is not disabled', async () => {
      const { element } = await mount(SelectComponent, LANGUAGE)
      const select = selectOf(element)

      expect(select.hasAttribute('aria-invalid')).toBe(false)
      expect(select.hasAttribute('aria-required')).toBe(false)
      expect(select.hasAttribute('disabled')).toBe(false)
    })

    test('invalid: the element says so, which turns the edge red, and the select is aria-invalid', async () => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, invalid: true })

      expect(element.dataset.invalid).toBe('true')
      expect(selectOf(element).getAttribute('aria-invalid')).toBe('true')
    })

    test('inactive: the element says so, which the look and the chevron\'s hint colour sit behind, and the select is disabled', async () => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, inactive: true })
      const select = selectOf(element)

      expect(element.dataset.inactive).toBe('true')
      expect(select.hasAttribute('disabled')).toBe(true)
      expect(select.classList).toContain('tw:group-data-[inactive=true]/text-input:cursor-not-allowed')
      expect(chevronOf(element).classList).toContain('tw:group-data-[inactive=true]/text-input:text-hint')
    })

    test('with neither a label nor an inputId, it is refused', () => {
      const error = errorFrom(() => SelectComponent.render({ slots: { options: LANGUAGES } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--select')
    })

    test.each([
      ['no options', []],
      ['one option', LANGUAGES.slice(0, 1)]
    ])('with %s, it is refused', (_, options) => {
      const error = errorFrom(() => SelectComponent.render({ ...LANGUAGE, slots: { options } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--select')
    })

    test('an option that is not a SelectOption\'s is refused', () => {
      const error = errorFrom(() => SelectComponent.render({ ...LANGUAGE, slots: { options: [...LANGUAGES, { values: { name: 'globe' } }] } }))

      expect(error).toBeInstanceOf(ArgumentError)
    })

    test.each([
      ['inPlace', { variant: 'inPlace' }],
      ['readonly', { readonly: true }],
      ['a type', { values: { label: 'Language', type: 'url' } }],
      ['a placeholder', { values: { label: 'Language', placeholder: 'Choose a language' } }],
      ['an inputmode', { values: { label: 'Language', inputmode: 'numeric' } }],
      ['a leading visual', { slots: { options: LANGUAGES, leadingVisual: { values: { name: 'globe' } } } }],
      ['a trailing visual', { slots: { options: LANGUAGES, trailingVisual: { values: { name: 'globe' } } } }],
      ['a trailing action', { slots: { options: LANGUAGES, trailingAction: { values: { label: 'Clear' }, slots: { icon: { values: { name: 'x' } } } } } }],
      ['an input action', { actions: { input: { identifier: 'yo-test--language-step', method: 'applyLanguage' } } }]
    ])('with TextInput\'s %s, it is refused', (_, options) => {
      const error = errorFrom(() => SelectComponent.render({ ...LANGUAGE, ...options }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--select')
    })
  })

  describe('#valueValueChanged', () => {
    test('a new value moves selected and chooses its option', async () => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, values: { label: 'Language', value: 'en' } })

      render(SelectComponent.render({ ...LANGUAGE, values: { label: 'Language', value: 'de' } }), element.parentElement)
      await nextTick()

      expect(optionsOf(element).map(option => option.hasAttribute('selected'))).toEqual([false, true, false, false])
      expect(selectOf(element).value).toBe('de')
    })

    test('rendering again with the same value keeps the user\'s choice', async () => {
      const { element } = await mount(SelectComponent, { ...LANGUAGE, values: { label: 'Language', value: 'en' } })
      selectOf(element).value = 'es'

      render(SelectComponent.render({ ...LANGUAGE, size: 'large', values: { label: 'Language', value: 'en' } }), element.parentElement)
      await nextTick()

      expect(element.dataset.size).toBe('large')
      expect(selectOf(element).value).toBe('es')
    })
  })

  describe('#invalidValue', () => {
    test('set by the SelectComponent itself, renders it again', async () => {
      const { element, component } = await mount(SelectComponent, LANGUAGE)
      const reported = []
      component.application.handleError = (error) => reported.push(error)

      component.invalidValue = true
      await nextTick()

      expect(reported).toEqual([])
      expect(element.dataset.invalid).toBe('true')
      expect(selectOf(element).getAttribute('aria-invalid')).toBe('true')
    })
  })

  describe('#inactiveValue', () => {
    test('set by the SelectComponent itself, disables the select', async () => {
      const { element, component } = await mount(SelectComponent, LANGUAGE)

      component.inactiveValue = true
      await nextTick()

      expect(element.dataset.inactive).toBe('true')
      expect(selectOf(element).hasAttribute('disabled')).toBe(true)
    })
  })

  describe('#change', () => {
    test('picking another option runs the caller\'s method with the new value', async () => {
      const select = await mountLanguageStep()

      select.value = 'de'
      select.dispatchEvent(new window.Event('change', { bubbles: true }))

      expect(applied).toEqual(['de'])
    })
  })
})
