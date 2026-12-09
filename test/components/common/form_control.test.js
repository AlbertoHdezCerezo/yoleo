/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { PickerFolder } from '../../../src/components/common/folder_picker_controller.js'
import { FormControlController } from '../../../src/components/common/form_control_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const NAME = { slots: { label: 'Name', textInput: { values: { value: 'Report' } } } }
const LANGUAGES = [
  { values: { value: 'en' }, slots: { default: 'English' } },
  { values: { value: 'de' }, slots: { default: 'Deutsch' } }
]
const CAPTION = 'Applies to links on this site and its subdomains.'
const ERROR = { variant: 'danger', slots: { default: 'Give the document a name.' } }
const FOLDER = {
  values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  props: { folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })] })] },
  slots: { hint: 'Only folders are listed, never your documents.' }
}
const VERTICAL = 'tw:flex-col'
const HORIZONTAL = 'tw:grid'
const WIDE_COLUMNS = 'tw:data-[layout=horizontal]:grid-cols-[6rem_minmax(0,1fr)]'
const NARROW_COLUMNS = 'tw:data-[layout=horizontal]:grid-cols-[3rem_minmax(0,1fr)]'
const UNDER_THE_FIELD = 'tw:col-start-2'

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const withSlots = (slots, args = {}) => ({ ...args, slots: { ...NAME.slots, ...slots } })
const labelOf = element => element.querySelector('label')
const inputOf = element => element.querySelector('input, select')
const messageOf = element => element.querySelector('[data-component="common--inline-message"]')
const captionOf = element => element.querySelector('p')

/** The user changes the field and leaves it: the native change event, which bubbles to the form control. */
const leaveChanged = async element => {
  inputOf(element).dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
}

describe('FormControl', () => {
  beforeAll(() => {
    // the folder picker's tree rows measure their labels
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('renders a vertical div with a label for the TextInput\'s input', async () => {
      const { element } = await mount(FormControlController, { ...NAME, id: 'name' })

      expect(element.localName).toBe('div')
      expect(element.classList).toContain(VERTICAL)
      expect(element.dataset).toMatchObject({ layout: 'vertical', labelWidth: 'wide', invalid: 'false' })
      expect(labelOf(element).textContent).toBe('Name')
      expect(labelOf(element).getAttribute('for')).toBe('name-input')
      expect(inputOf(element).id).toBe('name-input')
      expect(inputOf(element).value).toBe('Report')
      expect(inputOf(element).hasAttribute('aria-describedby')).toBe(false)
      expect(inputOf(element).hasAttribute('aria-required')).toBe(false)
      expect(inputOf(element).hasAttribute('aria-labelledby')).toBe(false)
    })

    test('without an id, the label points at the input through the generated one', async () => {
      const { element } = await mount(FormControlController, NAME)

      expect(element.id).toMatch(/^yo-common--form-control-\d+$/)
      expect(labelOf(element).getAttribute('for')).toBe(`${element.id}-input`)
      expect(inputOf(element).id).toBe(`${element.id}-input`)
    })

    test.each([
      ['select', { slots: { options: LANGUAGES } }, 'select'],
      ['codeInput', {}, 'input']
    ])('a %s gets the same wiring', async (slot, options, tag) => {
      const { element } = await mount(FormControlController, {
        id: 'field',
        values: { required: true },
        slots: { label: 'Field', caption: CAPTION, [slot]: options }
      })
      const input = element.querySelector(`${tag}[id]`)

      expect(input.id).toBe('field-input')
      expect(labelOf(element).getAttribute('for')).toBe('field-input')
      expect(input.getAttribute('aria-describedby')).toBe('field-caption')
      expect(input.getAttribute('aria-required')).toBe('true')
      expect(input.hasAttribute('aria-labelledby')).toBe(false)
    })

    test('a folderPicker\'s button is named by the label and the path, and described by the caption and the shown message', async () => {
      const { element } = await mount(FormControlController, {
        id: 'folder',
        layout: 'horizontal',
        labelWidth: 'narrow',
        invalid: true,
        values: { required: true, touched: true },
        slots: { label: 'Folder', folderPicker: { ...FOLDER, id: 'folder-picker' }, caption: CAPTION, validation: ERROR }
      })
      const button = element.querySelector('[data-component="common--folder-picker"] button')

      expect(button.id).toBe('folder-input')
      expect(labelOf(element).getAttribute('for')).toBe('folder-input')
      expect(labelOf(element).id).toBe('folder-label')
      expect(button.getAttribute('aria-labelledby')).toBe('folder-label folder-picker-path')
      expect(document.getElementById('folder-picker-path').textContent).toBe('/YoLeo')
      expect(button.hasAttribute('aria-label')).toBe(false)
      expect(button.getAttribute('aria-describedby')).toBe('folder-caption folder-validation')
      expect(button.getAttribute('aria-invalid')).toBe('true')
      expect(element.querySelector('[data-component="common--folder-picker"]').dataset.invalid).toBe('true')
    })

    test('a required folderPicker shows the mark, and its button stays without aria-required, which ARIA allows on no button', async () => {
      const { element } = await mount(FormControlController, { values: { required: true }, slots: { label: 'Folder', folderPicker: FOLDER } })

      expect(labelOf(element).querySelector('span[aria-hidden="true"]').textContent.trim()).toBe('*')
      expect(element.querySelector('[data-component="common--folder-picker"] button').hasAttribute('aria-required')).toBe(false)
    })

    test.each([
      ['no control', { label: 'Name' }],
      ['two controls', { ...NAME.slots, select: { slots: { options: LANGUAGES } } }],
      ['a folderPicker and another control', { ...NAME.slots, folderPicker: FOLDER }]
    ])('with %s, it is refused', (_, slots) => {
      const error = errorFrom(() => FormControlController.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--form-control')
    })

    test('without a label, it is refused', () => {
      const error = errorFrom(() => FormControlController.render({ slots: { textInput: { values: { value: 'Report' } } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--form-control')
    })

    test('a control\'s options its component refuses are refused when the form control renders', () => {
      const error = errorFrom(() => FormControlController.render(withSlots({ textInput: { values: { type: 'password' } } })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--text-input')
    })

    test('the caption sits under the field and describes it', async () => {
      const { element } = await mount(FormControlController, withSlots({ caption: CAPTION }, { id: 'site' }))

      expect(captionOf(element).id).toBe('site-caption')
      expect(captionOf(element).textContent).toBe(CAPTION)
      expect(element.lastElementChild).toBe(captionOf(element))
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('site-caption')
    })

    test('a message passed before the field is touched is not shown, even with invalid', async () => {
      const { element } = await mount(FormControlController, withSlots({ caption: CAPTION, validation: ERROR }, { id: 'name', invalid: true }))

      expect(messageOf(element)).toBeNull()
      expect(inputOf(element).hasAttribute('aria-invalid')).toBe(false)
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('name-caption')
    })

    test('touched from the caller shows the message at once', async () => {
      const { element } = await mount(FormControlController, withSlots({ validation: ERROR }, { id: 'name', invalid: true, values: { touched: true } }))

      expect(messageOf(element).id).toBe('name-validation')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('name-validation')
    })

    test('a code that didn\'t work, passed touched, marks the CodeInput invalid and describes it with the message', async () => {
      const { element } = await mount(FormControlController, {
        id: 'code',
        invalid: true,
        values: { touched: true },
        slots: { label: 'Pairing code', codeInput: {}, caption: CAPTION, validation: ERROR }
      })

      expect(element.querySelector('[data-component="common--code-input"]').dataset.invalid).toBe('true')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('code-caption code-validation')
    })

    test('a success message shows without marking the field invalid', async () => {
      const { element } = await mount(FormControlController, withSlots({ validation: { variant: 'success', slots: { default: 'Saved' } } }, {
        values: { touched: true }
      }))

      expect(messageOf(element).dataset.variant).toBe('success')
      expect(messageOf(element).textContent.trim()).toBe('Saved')
      expect(inputOf(element).hasAttribute('aria-invalid')).toBe(false)
      expect(element.querySelector('[data-component="common--text-input"]').dataset.invalid).toBe('false')
    })

    test('text alone is a default message', async () => {
      const { element } = await mount(FormControlController, withSlots({ validation: 'Taken from the link.' }, { values: { touched: true } }))

      expect(messageOf(element).dataset.variant).toBe('default')
      expect(messageOf(element).textContent.trim()).toBe('Taken from the link.')
    })

    test.each([
      ['textInput', NAME.slots, 'text-input'],
      ['folderPicker', { label: 'Folder', folderPicker: FOLDER }, 'folder-picker']
    ])('inactive makes its %s inactive', async (_, slots, control) => {
      const { element } = await mount(FormControlController, { inactive: true, slots })

      expect(element.dataset.inactive).toBe('true')
      expect(element.querySelector(`[data-component="common--${control}"]`).dataset.inactive).toBe('true')
    })

    test('an inactive field holds back its message and is not invalid, though touched', async () => {
      const { element } = await mount(FormControlController, withSlots({ validation: ERROR }, { inactive: true, invalid: true, values: { touched: true } }))

      expect(messageOf(element)).toBeNull()
      expect(inputOf(element).hasAttribute('aria-invalid')).toBe(false)
      expect(element.querySelector('[data-component="common--text-input"]').dataset.invalid).toBe('false')
    })

    test('required adds a mark hidden from screen readers, and the input is aria-required', async () => {
      const { element } = await mount(FormControlController, { ...NAME, values: { required: true } })
      const mark = labelOf(element).querySelector('[aria-hidden="true"]')

      expect(mark.getAttribute('aria-hidden')).toBe('true')
      expect(mark.textContent.trim()).toBe('*')
      expect(inputOf(element).getAttribute('aria-required')).toBe('true')
    })

    test('horizontal puts the label in a wide column, and the caption and message under the field', async () => {
      const { element } = await mount(FormControlController, withSlots({ caption: CAPTION, validation: ERROR }, {
        layout: 'horizontal', invalid: true, values: { touched: true }
      }))

      expect(element.dataset).toMatchObject({ layout: 'horizontal', labelWidth: 'wide' })
      expect(element.classList).toContain(HORIZONTAL)
      expect(element.classList).toContain(WIDE_COLUMNS)
      expect({ ...labelOf(element).firstElementChild.dataset }).toEqual(expect.objectContaining({ size: 'small', tone: 'muted' }))
      expect(captionOf(element).classList).toContain(UNDER_THE_FIELD)
      expect(messageOf(element).classList).toContain(UNDER_THE_FIELD)
    })

    test('labelWidth narrow swaps in the narrow column', async () => {
      const { element } = await mount(FormControlController, { ...NAME, layout: 'horizontal', labelWidth: 'narrow' })

      expect(element.dataset.labelWidth).toBe('narrow')
      expect(element.classList).toContain(NARROW_COLUMNS)
      expect(element.classList).not.toContain(WIDE_COLUMNS)
    })

    test('a labelWidth outside its list is refused', () => {
      const error = errorFrom(() => FormControlController.render({ ...NAME, labelWidth: 'medium' }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--form-control')
    })
  })

  describe('#change', () => {
    test('leaving a changed field touches it: the message shows, and the field is invalid and described by it', async () => {
      const { element, component } = await mount(FormControlController, withSlots({ caption: CAPTION, validation: ERROR }, { id: 'name', invalid: true }))

      await leaveChanged(element)

      expect(component.touchedValue).toBe(true)
      expect(messageOf(element).id).toBe('name-validation')
      expect(messageOf(element).dataset.variant).toBe('danger')
      expect(element.querySelector('[data-component="common--text-input"]').dataset.invalid).toBe('true')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('name-caption name-validation')
    })

    test('once touched, the message goes as soon as the caller stops passing it', async () => {
      const args = withSlots({ caption: CAPTION, validation: ERROR }, { id: 'name', invalid: true })
      const { element } = await mount(FormControlController, args)
      await leaveChanged(element)

      render(FormControlController.render(withSlots({ caption: CAPTION }, { id: 'name' })), element.parentElement)
      await nextTick()

      expect(messageOf(element)).toBeNull()
      expect(inputOf(element).hasAttribute('aria-invalid')).toBe(false)
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('name-caption')
    })

    test('once touched, a message the caller passes later shows at once', async () => {
      const { element } = await mount(FormControlController, { ...NAME, id: 'name' })
      await leaveChanged(element)

      render(FormControlController.render(withSlots({ validation: ERROR }, { id: 'name', invalid: true })), element.parentElement)
      await nextTick()

      expect(messageOf(element).id).toBe('name-validation')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
    })
  })
})
