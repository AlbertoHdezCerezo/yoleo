/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { IDBFactory } from 'fake-indexeddb'
import { render } from 'lit-html'
import { deserialize, serialize } from 'node:v8'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { LinkComponent } from '../../../../src/lib/ui_framework/components/link_component.js'
import { PickerFolder } from '../../../../src/lib/ui_framework/components/folder_picker_component.js'
import { ConfigurationEditorComponent } from '../../../../src/app/components/configurations/configuration_editor_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { BaseModel } from '../../../../src/lib/models/index.js'
import { Database } from '../../../../src/lib/storage/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

// jsdom has no structuredClone, which fake-indexeddb copies records with: a saved site and a taken website need one
globalThis.structuredClone ??= value => deserialize(serialize(value))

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
const FOLDERS = [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })] })]
const FOLDER = {
  slots: {
    label: 'Folder',
    folderPicker: {
      values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: FOLDERS },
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

// siteIsUnique's words, with the "Edit it" link (Cp05): built on first read, once the components are registered
let taken
const WORDS = {
  site: { label: 'Site', caption: 'Applies to links on this site and its subdomains.', placeholder: 'example.org' },
  folder: { label: 'Folder', hint: 'Only folders are listed, never your documents.', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  sizeLimit: { label: 'Size limit', noLimit: 'No limit', unit: 'MB', inputLabel: 'Limit in MB' },
  formats: { label: 'Formats', pdf: 'PDF', epub: 'EPUB' },
  buttons: { save: 'Save', cancel: 'Cancel', delete: 'Delete' },
  errors: {
    required: 'Choose a folder.',
    type: 'Enter a number.',
    siteIsAHostName: NOT_A_SITE,
    get siteIsUnique () {
      taken ??= html`arxiv.org already has a configuration. ${LinkComponent.render({ attributes: { href: '#arxiv-org' }, slots: { default: 'Edit it' } })}`
      return taken
    },
    folderPathIsAbsolute: 'Choose a folder from the top of your reMarkable.',
    folderPathHasNoEmptyName: 'Every folder needs a name.',
    sizeLimitIsPositive: 'Enter a size above 0 MB.',
    acceptedFormatsAreNotEmpty: 'Choose at least one format.'
  }
}
const DEFAULT_VALUES = { kind: 'default', folderPath: '/YoLeo' }
const SITE_VALUES = { kind: 'site', site: 'arxiv.org', folderPath: '/Papers' }

/**
 * @param {object} values the configuration's attributes
 * @returns {Promise<DownloadConfiguration>} validated, so its errors are filled; never saved
 */
const validated = async (values) => {
  const configuration = new DownloadConfiguration(values)
  await configuration.validate()
  return configuration
}

/** @returns {Promise<DownloadConfiguration>} a configuration in the vault */
const stored = async (values) => {
  const configuration = new DownloadConfiguration(values)
  await configuration.save()
  return configuration
}

const optionsFor = (configuration, draft, errors) => ConfigurationEditorComponent.optionsFor(configuration, { words: WORDS, draft, folders: FOLDERS, errors })
const checkedFormats = options => options.slots.formats.slots.checkboxes
  .filter(checkbox => checkbox.values.checked).map(checkbox => checkbox.values.value)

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
    return html`${ConfigurationEditorComponent.render({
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
      const { element } = await mount(ConfigurationEditorComponent, withSlots())
      const [folder, sizeLimit, formats] = fieldsOf(element).children

      expect(element.localName).toBe('form')
      expect(element.dataset).toMatchObject({ kind: 'default', sizeLimited: 'false' })
      expect(fieldsOf(element).children).toHaveLength(3)
      expect(folder.dataset.component).toBe('ui--form-control')
      expect(componentOf(folder, 'folder-picker')).toBeDefined()
      expect(sizeLimit.textContent).toContain('Size limit')
      expect(componentOf(sizeLimit, 'toggle')).toBeDefined()
      expect(formats.textContent).toContain('Formats')
      expect(componentOf(formats, 'checkbox-group')).toBeDefined()
      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Save', 'Cancel'])
      expect(componentOf(element, 'text-input')).toBeUndefined()
    })

    test('site renders the Site field first, and Delete at the end of the buttons', async () => {
      const { element } = await mount(ConfigurationEditorComponent, siteOptions({ delete: DELETE }))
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
      const { element } = await mount(ConfigurationEditorComponent, siteOptions())

      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Save', 'Cancel'])
    })

    test('the Site and Folder fields lay their label in the wide column, as the editor\'s own rows do', async () => {
      const { element } = await mount(ConfigurationEditorComponent, siteOptions())
      const [site, folder, sizeLimit, formats] = fieldsOf(element).children

      ;[site, folder].forEach(field => expect(field.dataset).toMatchObject({ layout: 'horizontal', labelWidth: 'wide' }))
      ;[sizeLimit, formats].forEach(row => {
        expect(row.dataset.layout).toBe('horizontal')
        expect(row.classList).toContain('tw:data-[layout=horizontal]:grid-cols-[6rem_minmax(0,1fr)]')
      })
    })

    test('without a size limit, "No limit" follows the switch', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }))
      const sizeLimit = fieldsOf(element).children[1]

      expect(sizeLimit.textContent).toContain('No limit')
      expect(componentOf(sizeLimit, 'text-input')).toBeUndefined()
    })

    test('sizeLimited swaps "No limit" for a small, 80px number field and the unit', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }, { sizeLimited: true }))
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
      const { element } = await mount(ConfigurationEditorComponent, withSlots())
      const formats = componentOf(element, 'checkbox-group')

      expect(labelledByText(componentOf(element, 'toggle'))).toBe('Size limit')
      expect(labelledByText(formats)).toBe('Formats')
      expect(formats.dataset.direction).toBe('horizontal')
    })

    test('the number field is described by the size\'s message, under it in the second column', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots(
        { sizeLimitInput: { ...SIZE_LIMIT_INPUT, invalid: true }, sizeLimitValidation: SIZE_LIMIT_VALIDATION },
        { sizeLimited: true }
      ))
      const input = componentOf(element, 'text-input').querySelector('input')
      const message = document.getElementById(input.getAttribute('aria-describedby'))

      expect(message.dataset.component).toBe('ui--inline-message')
      expect(message.textContent).toContain('Enter a size above 0 MB.')
      expect(message.classList).toContain('tw:col-start-2')
      expect(input.getAttribute('aria-invalid')).toBe('true')
    })

    test('without a message, the number field is described by nothing', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots({ sizeLimitInput: SIZE_LIMIT_INPUT }, { sizeLimited: true }))

      expect(componentOf(element, 'text-input').querySelector('input').hasAttribute('aria-describedby')).toBe(false)
      expect(componentOf(element, 'inline-message')).toBeUndefined()
    })

    test('Save is a small, primary submit button; Cancel a small, invisible one', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots())
      const [save, cancel] = buttonsOf(element)

      expect(save).toBe(submitOf(element))
      expect(save.dataset).toMatchObject({ variant: 'primary', size: 'small' })
      expect(cancel.getAttribute('type')).toBe('button')
      expect(cancel.dataset).toMatchObject({ variant: 'invisible', size: 'small' })
    })

    test('an inactive Save stays focusable and says it is unavailable', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots({ submit: { ...SUBMIT, inactive: true } }))

      expect(submitOf(element).hasAttribute('disabled')).toBe(false)
      expect(submitOf(element).getAttribute('aria-disabled')).toBe('true')
    })

    test('the form is named by the place\'s title', async () => {
      const { element } = await mount(ConfigurationEditorComponent, withSlots({}, { aria: { labelledby: 'configuration-default-title' } }))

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
      const error = errorFrom(() => ConfigurationEditorComponent.render(options()))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-configurations--configuration-editor')
    })
  })

  describe('.optionsFor', () => {
    beforeEach(async () => {
      // the configuration's rules read the vault: an empty one per test
      BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
    })

    test('the default has no Site field nor Delete, and shows its folder, no limit and every format', async () => {
      const options = optionsFor(await validated(DEFAULT_VALUES))

      expect(options).toMatchObject({ kind: 'default', sizeLimited: false, slots: { site: null, sizeLimitInput: null, delete: null } })
      expect(options.slots.folder.slots.folderPicker.values.path).toBe('/YoLeo')
      expect(options.slots.folder.slots.folderPicker.props.folders).toBe(FOLDERS)
      expect(options.slots.sizeLimit.values.checked).toBe(false)
      expect(checkedFormats(options)).toEqual(['pdf', 'epub'])
    })

    test('a new site shows its website in the Site field, and no Delete until it is saved', async () => {
      const options = optionsFor(await validated(SITE_VALUES))

      expect(options.kind).toBe('site')
      expect(options.slots.site.slots.textInput.values.value).toBe('arxiv.org')
      expect(options.slots.folder.slots.folderPicker.values.path).toBe('/Papers')
      expect(options.slots.delete).toBeNull()
    })

    test('a saved site gets Delete', async () => {
      const options = optionsFor(await stored(SITE_VALUES))

      expect(options.slots.delete.slots.default).toBe('Delete')
    })

    test.each([
      [20_000_000, '20'],
      [1_500_000, '1.5']
    ])('a limit of %i bytes shows as %s MB', async (bytes, megabytes) => {
      const options = optionsFor(await validated({ ...SITE_VALUES, sizeLimit: bytes }))

      expect(options.sizeLimited).toBe(true)
      expect(options.slots.sizeLimit.values.checked).toBe(true)
      expect(options.slots.sizeLimitInput.values.value).toBe(megabytes)
    })

    test('some formats: only those are checked', async () => {
      const options = optionsFor(await validated({ ...SITE_VALUES, acceptedFormats: ['epub'] }))

      expect(checkedFormats(options)).toEqual(['epub'])
    })

    test('the words name the fields, the formats and the buttons, and the options render as the editor', async () => {
      const { element } = await mount(ConfigurationEditorComponent, optionsFor(await stored({ ...SITE_VALUES, sizeLimit: 20_000_000 })))

      ;['Site', 'Folder', 'Size limit', 'MB', 'Formats', 'PDF', 'EPUB', 'Save', 'Cancel', 'Delete']
        .forEach(words => expect(element.textContent).toContain(words))
      expect(componentsOf(element, 'text-input').map(input => input.querySelector('input').value)).toEqual(['arxiv.org', '20'])
    })

    test.each([
      ['siteIsAHostName', { ...SITE_VALUES, site: 'arxiv.org/pdf' }, options => options.slots.site],
      ['required', { ...SITE_VALUES, folderPath: '' }, options => options.slots.folder],
      ['folderPathIsAbsolute', { ...SITE_VALUES, folderPath: 'Papers' }, options => options.slots.folder],
      ['sizeLimitIsPositive', { ...SITE_VALUES, sizeLimit: 0 }, options => ({
        invalid: options.slots.sizeLimitInput.invalid,
        slots: { validation: options.slots.sizeLimitValidation }
      })],
      ['acceptedFormatsAreNotEmpty', { ...SITE_VALUES, acceptedFormats: [] }, options => ({
        invalid: options.slots.formats.slots.checkboxes.every(checkbox => checkbox.invalid),
        slots: { validation: options.slots.formats.slots.validation }
      })]
    ])('%s marks its field invalid and shows its words under it', async (rule, values, fieldOf) => {
      const options = optionsFor(await validated(values))
      const field = fieldOf(options)

      expect(field.invalid).toBe(true)
      expect(field.slots.validation).toEqual({ variant: 'danger', slots: { default: WORDS.errors[rule] } })
    })

    test('a field with several errors shows the first one\'s words', async () => {
      const configuration = await validated({ ...SITE_VALUES, folderPath: 'Papers/' })
      const options = optionsFor(configuration)

      expect(configuration.errors.map(({ rule }) => rule)).toEqual(['folderPathIsAbsolute', 'folderPathHasNoEmptyName'])
      expect(options.slots.folder.slots.validation.slots.default).toBe(WORDS.errors.folderPathIsAbsolute)
    })

    test('siteIsUnique keeps its "Edit it" link, shown once the form is saved (Cp05)', async () => {
      await stored(SITE_VALUES)
      const options = optionsFor(await validated(SITE_VALUES))
      const { element } = await mount(ConfigurationEditorComponent, { ...options, values: { ...options.values, submissions: 1 } })
      const site = fieldsOf(element).children[0]

      expect(options.slots.site.slots.validation.slots.default).toBe(WORDS.errors.siteIsUnique)
      expect(site.querySelector('a[href="#arxiv-org"]').textContent.trim()).toBe('Edit it')
    })

    test('an error about the whole configuration has no field, so it needs no words', async () => {
      await stored(DEFAULT_VALUES)
      const configuration = await validated(DEFAULT_VALUES)
      const options = ConfigurationEditorComponent.optionsFor(configuration, { words: { ...WORDS, errors: {} }, folders: FOLDERS })

      expect(configuration.errors.map(({ rule }) => rule)).toEqual(['isTheOnlyDefault'])
      expect(Object.values(options.slots).filter(slot => slot?.invalid)).toEqual([])
    })

    test('a website on the default has no field there, so it needs no words', async () => {
      const configuration = await validated({ ...DEFAULT_VALUES, site: 'arxiv.org' })
      const options = ConfigurationEditorComponent.optionsFor(configuration, { words: { ...WORDS, errors: {} }, folders: FOLDERS })

      expect(configuration.errors.map(({ rule }) => rule)).toEqual(['siteOnlyForSites'])
      expect(options.slots.site).toBeNull()
    })

    test('the folder picker marks the folder at the configuration\'s path, once it is listed', async () => {
      const listed = optionsFor(await validated(DEFAULT_VALUES))
      const unlisted = optionsFor(await validated({ ...DEFAULT_VALUES, folderPath: '/Books' }))

      expect(listed.slots.folder.slots.folderPicker.values.selectedId).toBe('yoleo')
      expect(unlisted.slots.folder.slots.folderPicker.values.selectedId).toBe('')
    })

    test('a rule without words raises an ArgumentError', async () => {
      const configuration = await validated({ ...SITE_VALUES, sizeLimit: 0 })
      const { sizeLimitIsPositive: _, ...errors } = WORDS.errors
      const error = errorFrom(() => ConfigurationEditorComponent.optionsFor(configuration, { words: { ...WORDS, errors }, folders: FOLDERS }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error).toMatchObject({ rule: 'sizeLimitIsPositive', field: 'sizeLimit' })
    })

    test('the draft wins over the model for the size, while the model holds no number', async () => {
      const configuration = await validated({ ...SITE_VALUES, sizeLimit: NaN })
      const options = optionsFor(configuration, { sizeLimit: 'abc' })

      expect(options.slots.sizeLimitInput).toMatchObject({ invalid: true, values: { value: 'abc' } })
      expect(options.slots.sizeLimitValidation.slots.default).toBe(WORDS.errors.type)
    })

    test('a draft size turns the limit on, even before the model holds one', async () => {
      const options = optionsFor(await validated(SITE_VALUES), { sizeLimit: '' })

      expect(options.sizeLimited).toBe(true)
      expect(options.slots.sizeLimitInput.values.value).toBe('')
    })

    test('the draft wins over the model for the site, as typed before it is normalised', async () => {
      const options = optionsFor(await validated({ ...SITE_VALUES, site: 'WWW.ArXiv.org' }), { site: 'WWW.ArXiv.org' })

      expect(options.slots.site.slots.textInput.values.value).toBe('WWW.ArXiv.org')
    })

    test('errors given win over the model\'s, as a view that keeps a refused save\'s errors passes them', async () => {
      const configuration = DownloadConfiguration.fromObject({ ...SITE_VALUES, sizeLimit: 0 })
      const options = optionsFor(configuration, {}, [{ field: 'sizeLimit', rule: 'sizeLimitIsPositive' }])

      expect(configuration.errors).toEqual([])
      expect(options.slots.sizeLimitInput.invalid).toBe(true)
      expect(options.slots.sizeLimitValidation.slots.default).toBe(WORDS.errors.sizeLimitIsPositive)
    })

    test('no errors given leaves every field valid, whatever the model\'s', async () => {
      const options = optionsFor(await validated({ ...SITE_VALUES, sizeLimit: 0 }), {}, [])

      expect(options.slots.sizeLimitInput.invalid).toBe(false)
      expect(options.slots.sizeLimitValidation).toBeNull()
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

      expect(componentsOf(form, 'form-control').map(field => field.getAttribute('data-yo-ui--form-control-touched-value')))
        .toEqual(['true', 'true'])
      expect(form.textContent).toContain(NOT_A_SITE)
    })
  })
})
