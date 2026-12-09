/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { CheckboxComponent } from '../../../../src/lib/ui_framework/components/checkbox_component.js'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const PDF = { slots: { default: 'PDF' } }
const BASE_LOOK = ['tw:flex', 'tw:items-start', 'tw:gap-2.5', 'tw:cursor-pointer', 'tw:text-ink']
const INACTIVE_LOOK = ['tw:data-[inactive=true]:cursor-not-allowed', 'tw:data-[inactive=true]:text-hint']

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const inputOf = element => element.querySelector('input')
const labelTextOf = element => element.querySelector(`#${inputOf(element).getAttribute('aria-labelledby')}`)

// A view with a checkbox of its own, as the Fn26 flag will be: it records what its change method sees.
const seen = []
class FolderChoice extends BaseComponent {
  static {
    this.identifier = 'yo-test--folder-choice'
    this.variants('inactive', { false: '', true: '' }, { default: false })
  }

  static template () {
    return CheckboxComponent.render({
      inactive: this.inactive,
      slots: { default: 'Always use this folder for arxiv.org' },
      actions: { change: this.boundMethodToChildComponent('rememberFolder') }
    })
  }

  rememberFolder (event) {
    const checkbox = this.application.getControllerForElementAndIdentifier(event.currentTarget, CheckboxComponent.identifier)
    seen.push({ target: event.target, checkedValue: checkbox.checkedValue, checked: event.target.checked })
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountFolderChoice = async (args = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(FolderChoice.identifier, FolderChoice)
  render(FolderChoice.render(args), container)
  await application.start()
  return container.querySelector('label')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  seen.length = 0
})

describe('Checkbox', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a label with an unchecked checkbox and the label text, which names it', async () => {
      const { element } = await mount(CheckboxComponent, PDF)
      const input = inputOf(element)

      expect(element.localName).toBe('label')
      expect([...element.classList]).toEqual(expect.arrayContaining(BASE_LOOK))
      expect(element.dataset).toMatchObject({ inactive: 'false', invalid: 'false', labelVisuallyHidden: 'false' })
      expect(input.type).toBe('checkbox')
      expect(input.checked).toBe(false)
      expect(input.indeterminate).toBe(false)
      expect(labelTextOf(element).textContent).toBe('PDF')
      expect(input.hasAttribute('aria-describedby')).toBe(false)
      expect(input.hasAttribute('aria-disabled')).toBe(false)
      expect(input.hasAttribute('aria-invalid')).toBe(false)
    })

    test('checked, checks the input', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, values: { checked: true } })

      expect(inputOf(element).checked).toBe(true)
    })

    test('indeterminate, sets the input\'s indeterminate property, and no aria-checked', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, values: { indeterminate: true } })

      expect(inputOf(element).indeterminate).toBe(true)
      expect(inputOf(element).hasAttribute('aria-checked')).toBe(false)
    })

    test('writes name and value on the input', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, values: { name: 'formats', value: 'pdf' } })

      expect(inputOf(element).name).toBe('formats')
      expect(inputOf(element).value).toBe('pdf')
    })

    test('inactive, writes its look and aria-disabled, never disabled, and stays focusable', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, inactive: true })
      const input = inputOf(element)
      input.focus()

      expect(element.dataset.inactive).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(INACTIVE_LOOK))
      expect(input.getAttribute('aria-disabled')).toBe('true')
      expect(input.hasAttribute('disabled')).toBe(false)
      expect(document.activeElement).toBe(input)
    })

    test('an inactive checked box gets the hint fill, not the page fill', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, inactive: true, values: { checked: true } })

      expect([...inputOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:aria-disabled:checked:bg-hint', 'tw:aria-disabled:not-checked:not-indeterminate:bg-page'
      ]))
    })

    test('in forced colours, lets the browser draw its own box, so checked and indeterminate still show', async () => {
      const { element } = await mount(CheckboxComponent, PDF)

      expect(inputOf(element).classList).toContain('tw:forced-colors:appearance-auto')
    })

    test('invalid, writes data-invalid and aria-invalid, which gives the input its danger edge', async () => {
      const { element } = await mount(CheckboxComponent, { ...PDF, invalid: true })

      expect(element.dataset.invalid).toBe('true')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(inputOf(element).classList).toContain('tw:not-aria-disabled:aria-invalid:border-danger')
    })

    test('a caption sits under the label text and describes the input', async () => {
      const { element } = await mount(CheckboxComponent, { slots: { default: 'EPUB', caption: 'Books and long articles' } })
      const caption = element.querySelector(`#${inputOf(element).getAttribute('aria-describedby')}`)

      expect(caption.textContent).toBe('Books and long articles')
      expect(caption.previousElementSibling).toBe(labelTextOf(element))
      expect(labelTextOf(element).textContent).toBe('EPUB')
    })

    test('with a hidden label, writes its 24px box and keeps the text for screen readers', async () => {
      const { element } = await mount(CheckboxComponent, { labelVisuallyHidden: true, slots: { default: 'Select Annual report 2025' } })

      expect(element.dataset.labelVisuallyHidden).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining([
        'tw:data-[label-visually-hidden=true]:inline-flex', 'tw:size-6'
      ]))
      expect(labelTextOf(element).classList).toContain('tw:sr-only')
      expect(labelTextOf(element).textContent).toBe('Select Annual report 2025')
    })

    test('without a label, it is refused', () => {
      const error = errorFrom(() => CheckboxComponent.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--checkbox')
    })

    test('the caller rendering it again with a new checked checks it', async () => {
      const { element } = await mount(CheckboxComponent, PDF)

      render(CheckboxComponent.render({ ...PDF, values: { checked: true } }), element.parentElement)
      await nextTick()

      expect(inputOf(element).checked).toBe(true)
    })

    test('is exported by the Ui index', () => {
      expect(Ui.Checkbox).toBe(CheckboxComponent)
    })
  })

  describe('#change', () => {
    test('a click checks the box and keeps it in checked', async () => {
      const { element, component } = await mount(CheckboxComponent, PDF)

      inputOf(element).click()
      await nextTick()

      expect(component.checkedValue).toBe(true)
      expect(inputOf(element).checked).toBe(true)
    })

    test('a click on an indeterminate box checks it and clears the dash', async () => {
      const { element, component } = await mount(CheckboxComponent, { ...PDF, values: { indeterminate: true } })

      inputOf(element).click()
      await nextTick()

      expect(component.checkedValue).toBe(true)
      expect(component.indeterminateValue).toBe(false)
      expect(inputOf(element).indeterminate).toBe(false)
    })

    test('runs before the caller\'s method, which gets the event with the input as its target', async () => {
      const element = await mountFolderChoice()

      inputOf(element).click()
      await nextTick()

      expect(seen).toEqual([{ target: inputOf(element), checkedValue: true, checked: true }])
    })

    test('a click on the label text checks the box too', async () => {
      const element = await mountFolderChoice()

      labelTextOf(element).click()
      await nextTick()

      expect(inputOf(element).checked).toBe(true)
      expect(seen).toHaveLength(1)
    })
  })

  describe('#guard', () => {
    test.each([
      ['the input', element => inputOf(element)],
      ['the label text', element => labelTextOf(element)]
    ])('inactive, a click on %s changes nothing and never reaches the caller', async (_, clicked) => {
      const element = await mountFolderChoice({ inactive: true })

      clicked(element).click()
      await nextTick()

      expect(inputOf(element).checked).toBe(false)
      expect(seen).toEqual([])
    })
  })
})
