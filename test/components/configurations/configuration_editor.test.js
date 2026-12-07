/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { PickerFolder } from '../../../src/components/common/folder_picker_controller.js'
import ConfigurationEditor from '../../../src/components/configurations/configuration_editor_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const VALUES = { sizeLimitLabel: 'Size limit', noLimitText: 'No limit', unitText: 'MB', formatsLabel: 'Formats' }
const NOT_A_SITE = 'Enter a website, like example.org.'
const siteField = (site = 'arxiv.org') => ({
  invalid: site === '',
  slots: {
    label: 'Site',
    caption: 'Applies to links on this site and its subdomains.',
    textInput: { size: 'small', values: { value: site, placeholder: 'example.org' } },
    validation: site === '' ? { variant: 'danger', slots: { default: NOT_A_SITE } } : null
  }
})
const FOLDER = {
  slots: {
    label: 'Folder',
    folderPicker: {
      values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })] })] },
      slots: { hint: 'Only folders are listed, never your documents.' }
    }
  }
}
const SIZE_LIMIT = { values: { checked: false } }
const SIZE_LIMIT_INPUT = { values: { value: '20', label: 'Limit in MB', inputmode: 'numeric' } }
const SIZE_LIMIT_VALIDATION = { variant: 'danger', slots: { default: 'Enter a size above 0 MB.' } }
const FORMATS = {
  slots: {
    checkboxes: [
      { values: { checked: true, value: 'pdf' }, slots: { default: 'PDF' } },
      { values: { checked: true, value: 'epub' }, slots: { default: 'EPUB' } }
    ]
  }
}
const SUBMIT = { slots: { default: 'Save' } }
const CANCEL = { slots: { default: 'Cancel' } }
const DELETE = { slots: { default: 'Delete', leadingVisual: { values: { name: 'trash' } } } }
const SLOTS = { folder: FOLDER, sizeLimit: SIZE_LIMIT, formats: FORMATS, submit: SUBMIT, cancel: CANCEL }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const withSlots = (slots = {}, args = {}) => ({ ...args, values: { ...VALUES, ...args.values }, slots: { ...SLOTS, ...slots } })
const siteOptions = (slots = {}, args = {}) => withSlots({ site: siteField(), ...slots }, { kind: 'site', ...args })
const componentsOf = (element, name) => [...element.querySelectorAll(`[data-component$="--${name}"]`)]
const componentOf = (element, name) => componentsOf(element, name)[0]
const fieldsOf = element => element.children[0]
const buttonsOf = element => [...element.children[1].children]
const submitOf = element => element.querySelector('button[type="submit"]')
const labelledByText = element => element.getAttribute('aria-labelledby').split(' ')
  .map(id => document.getElementById(id).textContent.trim()).join(' ')

// The view that shows the editor, as Configurations will: it passes the site, and saves on submit.
const saved = []
class ConfigurationView extends BaseComponent {
  static {
    this.identifier = 'yo-test--configuration-view'
    this.prop('site')
  }

  static template () {
    return html`${ConfigurationEditor.render({
      ...siteOptions({ site: siteField(this.site) }),
      id: 'editor',
      actions: { save: this.boundMethodToChildComponent('saveConfiguration') }
    })}`
  }

  saveConfiguration (event) {
    saved.push(event)
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
/**
 * @param {{ site?: string }} [props]
 * @returns {Promise<HTMLFormElement>} the editor the view rendered
 */
const mountView = async ({ site = 'arxiv.org' } = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(ConfigurationView.identifier, ConfigurationView)
  render(ConfigurationView.render({ props: { site } }), container)
  await application.start()
  return container.querySelector('form')
}

describe('ConfigurationEditor', () => {
  beforeAll(() => {
    // the folder picker's tree rows measure their labels
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })
  afterEach(() => {
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
    saved.length = 0
  })

  describe('.render', () => {
    test('default renders the Folder field, the Size limit and Formats rows, then Save and Cancel, and no Site field nor Delete', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots())
      const [folder, sizeLimit, formats] = fieldsOf(element).children

      expect(element.localName).toBe('form')
      expect(element.dataset).toMatchObject({ kind: 'default', sizeLimited: 'false' })
      expect(fieldsOf(element).children).toHaveLength(3)
      expect(folder.dataset.component).toBe('common--form-control')
      expect(componentOf(folder, 'folder-picker')).toBeDefined()
      expect(sizeLimit.textContent).toContain('Size limit')
      expect(componentOf(sizeLimit, 'toggle')).toBeDefined()
      expect(formats.textContent).toContain('Formats')
      expect(componentOf(formats, 'checkbox-group')).toBeDefined()
      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Save', 'Cancel'])
      expect(componentOf(element, 'text-input')).toBeUndefined()
    })

    test('site renders the Site field first, and Delete at the end of the buttons', async () => {
      const { element } = await mount(ConfigurationEditor, siteOptions({ delete: DELETE }))
      const [site, folder] = fieldsOf(element).children
      const deleteButton = buttonsOf(element)[2]

      expect(element.dataset.kind).toBe('site')
      expect(fieldsOf(element).children).toHaveLength(4)
      expect(site.querySelector('label').textContent).toContain('Site')
      expect(componentOf(site, 'text-input')).toBeDefined()
      expect(folder.querySelector('label').textContent).toContain('Folder')
      expect(deleteButton.textContent.trim()).toBe('Delete')
      expect(deleteButton.dataset).toMatchObject({ variant: 'invisible', size: 'small' })
      expect(deleteButton.classList).toContain('tw:ml-auto')
    })

    test('a new site renders Save and Cancel only', async () => {
      const { element } = await mount(ConfigurationEditor, siteOptions())

      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Save', 'Cancel'])
    })

    test('the Site and Folder fields lay their label in the wide column, as the editor\'s own rows do', async () => {
      const { element } = await mount(ConfigurationEditor, siteOptions())
      const [site, folder, sizeLimit, formats] = fieldsOf(element).children

      ;[site, folder].forEach(field => expect(field.dataset).toMatchObject({ layout: 'horizontal', labelWidth: 'wide' }))
      ;[sizeLimit, formats].forEach(row => {
        expect(row.dataset.layout).toBe('horizontal')
        expect(row.classList).toContain('tw:data-[layout=horizontal]:grid-cols-[6rem_minmax(0,1fr)]')
      })
    })

    test('without a size limit, "No limit" follows the switch', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }))
      const sizeLimit = fieldsOf(element).children[1]

      expect(sizeLimit.textContent).toContain('No limit')
      expect(componentOf(sizeLimit, 'text-input')).toBeUndefined()
    })

    test('sizeLimited swaps "No limit" for a small, 80px number field and the unit', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }, { sizeLimited: true }))
      const sizeLimit = fieldsOf(element).children[1]
      const input = componentOf(sizeLimit, 'text-input')

      expect(sizeLimit.textContent).not.toContain('No limit')
      expect(sizeLimit.textContent).toContain('MB')
      expect(input.dataset.size).toBe('small')
      expect(input.classList).toContain('tw:w-20')
      expect(input.classList).not.toContain('tw:w-full')
      expect(input.querySelector('input').getAttribute('aria-label')).toBe('Limit in MB')
    })

    test('the switch and the checkbox group are labelled by the editor\'s visible labels, the boxes in a row', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots())
      const formats = componentOf(element, 'checkbox-group')

      expect(labelledByText(componentOf(element, 'toggle'))).toBe('Size limit')
      expect(labelledByText(formats)).toBe('Formats')
      expect(formats.dataset.direction).toBe('horizontal')
    })

    test('the number field is described by the size\'s message, under it in the second column', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots(
        { sizeLimitInput: { ...SIZE_LIMIT_INPUT, invalid: true }, sizeLimitValidation: SIZE_LIMIT_VALIDATION },
        { sizeLimited: true }
      ))
      const input = componentOf(element, 'text-input').querySelector('input')
      const message = document.getElementById(input.getAttribute('aria-describedby'))

      expect(message.dataset.component).toBe('common--inline-message')
      expect(message.textContent).toContain('Enter a size above 0 MB.')
      expect(message.classList).toContain('tw:col-start-2')
      expect(input.getAttribute('aria-invalid')).toBe('true')
    })

    test('without a message, the number field is described by nothing', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }, { sizeLimited: true }))

      expect(componentOf(element, 'text-input').querySelector('input').hasAttribute('aria-describedby')).toBe(false)
      expect(componentOf(element, 'inline-message')).toBeUndefined()
    })

    test('Save is a small, primary submit button; Cancel a small, invisible one', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots())
      const [save, cancel] = buttonsOf(element)

      expect(save).toBe(submitOf(element))
      expect(save.dataset).toMatchObject({ variant: 'primary', size: 'small' })
      expect(cancel.getAttribute('type')).toBe('button')
      expect(cancel.dataset).toMatchObject({ variant: 'invisible', size: 'small' })
    })

    test('an inactive Save stays focusable and says it is unavailable', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots({ submit: { ...SUBMIT, inactive: true } }))

      expect(submitOf(element).hasAttribute('disabled')).toBe(false)
      expect(submitOf(element).getAttribute('aria-disabled')).toBe('true')
    })

    test('the form is named by the place\'s title', async () => {
      const { element } = await mount(ConfigurationEditor, withSlots({}, { aria: { labelledby: 'configuration-default-title' } }))

      expect(element.getAttribute('aria-labelledby')).toBe('configuration-default-title')
    })

    test.each([
      ['a site without its Site field', () => withSlots({}, { kind: 'site' })],
      ['the default with a Site field', () => withSlots({ site: siteField() })],
      ['the default with Delete', () => withSlots({ delete: DELETE })],
      ['a size limit without its number field', () => withSlots({}, { sizeLimited: true })],
      ['a missing label', () => withSlots({}, { values: { formatsLabel: '' } })],
      ['a missing "No limit"', () => withSlots({}, { values: { noLimitText: '' } })]
    ])('%s is refused', (_, options) => {
      const error = errorFrom(() => ConfigurationEditor.render(options()))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-configurations--configuration-editor')
    })
  })

  describe('#save', () => {
    test('pressing Save runs save without the page navigating', async () => {
      const form = await mountView()
      submitOf(form).click()

      expect(saved).toHaveLength(1)
      expect(saved[0].type).toBe('submit')
      expect(saved[0].defaultPrevented).toBe(true)
    })

    test('submitting from the Site field, as Enter does, runs save', async () => {
      const form = await mountView()
      const siteInput = componentOf(form, 'text-input').querySelector('input')
      siteInput.focus()
      form.requestSubmit()

      // Enter submits the form the field belongs to, through its submit button
      expect(siteInput.form).toBe(form)
      expect(submitOf(form).form).toBe(form)
      expect(saved).toHaveLength(1)
      expect(saved[0].defaultPrevented).toBe(true)
    })

    test('saving marks the fields touched, so the message for a field left wrong shows', async () => {
      const form = await mountView({ site: '' })

      expect(form.textContent).not.toContain(NOT_A_SITE)

      submitOf(form).click()
      await nextTick()

      expect(componentsOf(form, 'form-control').map(field => field.getAttribute('data-yo-common--form-control-touched-value')))
        .toEqual(['true', 'true'])
      expect(form.textContent).toContain(NOT_A_SITE)
    })
  })
})
