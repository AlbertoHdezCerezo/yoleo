/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { DownloadConfiguration } from '../../../../src/app/models/download_configuration.js'
import { PickerFolder } from '../../../../src/lib/ui_framework/components/folder_picker_component.js'
import { icons } from '../../../../src/lib/ui_framework/components/icons.js'
import { ConfigurationEditorComponent } from '../../../../src/app/components/configurations/configuration_editor_component.js'
import SiteConfigurationRow from '../../../../src/app/components/configurations/site_configuration_row.js'
import { BaseComponent, StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const WORDS = {
  defaultName: 'Default',
  newSite: 'New site',
  formats: { every: 'PDF and EPUB', pdf: 'PDF only', epub: 'EPUB only' },
  noLimit: 'No download size limit',
  megabytes: count => `${count} MB`
}

const EDITOR_WORDS = {
  site: { label: 'Site', caption: 'Applies to links on this site.', placeholder: 'example.org' },
  folder: { label: 'Folder', hint: 'Only folders are listed.', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  sizeLimit: { label: 'Size limit', noLimit: 'No limit', unit: 'MB', inputLabel: 'Limit in MB' },
  formats: { label: 'Formats', pdf: 'PDF', epub: 'EPUB' },
  buttons: { save: 'Save', cancel: 'Cancel', delete: 'Delete' }
}

const FOLDERS = [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [] })]

// as the view lists them: stored, so not drafts
const defaultConfiguration = (values = {}) => DownloadConfiguration.fromRecord({ id: 'default-id', kind: 'default', folderPath: '/YoLeo', ...values })
const siteConfiguration = (values = {}) => DownloadConfiguration.fromRecord({
  id: 'arxiv-id', kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', acceptedFormats: ['pdf'], ...values
})
// a site being added: not saved yet
const newSiteConfiguration = (values = {}) => DownloadConfiguration.fromObject({ kind: 'site', folderPath: '/YoLeo', ...values })

const editorFor = configuration => ConfigurationEditorComponent.optionsFor(configuration, { words: EDITOR_WORDS, folders: FOLDERS })

// The view the rows sit in, as the Configurations view will be: it records what its rows report.
const reported = []
let rowsOf = () => []
class Configurations extends BaseComponent {
  static {
    this.identifier = 'yo-test--configurations'
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    return Components.Ui.List.render({ aria: { label: 'Sites' }, selecting: this.selecting, slots: { items: rowsOf(this) } })
  }

  toggleOpen () { reported.push('open') }
  toggleSelection (event) { reported.push(['select', event.detail.selected]) }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []

/**
 * Mounts the view with the row of the configuration, built with the options on top of the required ones, and gives
 * the row's element.
 *
 * @param {DownloadConfiguration} configuration
 * @param {object} [options] optionsFor's options
 * @param {object} [list]
 * @param {boolean} [list.selecting] whether the list is in select mode
 * @returns {Promise<Element>}
 */
const mountRow = async (configuration, options = {}, { selecting = false } = {}) => {
  rowsOf = view => [SiteConfigurationRow.optionsFor(configuration, {
    id: 'configuration-1',
    words: WORDS,
    open: view.boundMethodToChildComponent('toggleOpen'),
    ...options,
    ...(options.select && { select: view.boundMethodToChildComponent('toggleSelection') })
  })]
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Configurations.identifier, Configurations)
  render(Configurations.render({ values: { selecting } }), container)
  await application.start()
  return container.querySelector('[data-controller="yo-ui--list-item"]')
}

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

/** The error optionsFor raises for the configuration with the options on top of the required ones. */
const optionsErrorFor = (configuration, options) => errorFrom(() => SiteConfigurationRow.optionsFor(configuration, {
  id: 'configuration-1',
  words: WORDS,
  open: { identifier: Configurations.identifier, method: 'toggleOpen' },
  ...options
}))

const shapesOf = icon => [...icon.children].map(child => child.outerHTML).join('')
const descriptionsOf = row => [...row.querySelectorAll('[data-controller="yo-ui--list-item-description"]')]
const lineTextOf = line => line.textContent.replace(/\s+/g, ' ').trim()
const titleButtonOf = row => row.querySelector('#configuration-1-title').closest('button')
const visualsOf = row => [...row.querySelectorAll(':scope > div > span > svg')]

describe('SiteConfigurationRow', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
  })

  afterEach(() => {
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
    reported.length = 0
  })

  describe('.optionsFor', () => {
    test('draws the default with the star and the default\'s name', async () => {
      const row = await mountRow(defaultConfiguration())
      const [leading] = visualsOf(row)

      expect(row.querySelector('#configuration-1-title').textContent.trim()).toBe('Default')
      expect(shapesOf(leading)).toBe(icons.star)
    })

    test('draws a site with the globe and its site', async () => {
      const row = await mountRow(siteConfiguration())
      const [leading] = visualsOf(row)

      expect(row.querySelector('#configuration-1-title').textContent.trim()).toBe('arxiv.org')
      expect(shapesOf(leading)).toBe(icons.globe)
    })

    test('names a site not saved yet by the new site\'s words, whatever its Site field holds (Cp04)', async () => {
      const row = await mountRow(newSiteConfiguration({ site: 'arxi' }))

      expect(row.querySelector('#configuration-1-title').textContent.trim()).toBe('New site')
    })

    test('draws the folder line with the folder path as a path, then the formats and size limit line', async () => {
      const row = await mountRow(siteConfiguration({ folderPath: '/YoLeo/Conferences/NeurIPS' }))
      const [folder, facts] = descriptionsOf(row)

      expect(shapesOf(folder.querySelector('svg'))).toBe(icons.folder)
      expect(folder.textContent).toContain('/YoLeo/Conferences/NeurIPS')
      expect(folder.dataset.path).toBe('true')
      expect(shapesOf(facts.querySelector('svg'))).toBe(icons.file)
      expect(lineTextOf(facts)).toBe('PDF only · No download size limit')
    })

    test.each([
      [null, 'PDF and EPUB'],
      [['pdf', 'epub'], 'PDF and EPUB'],
      [['epub', 'pdf'], 'PDF and EPUB'],
      [['pdf'], 'PDF only'],
      [['epub'], 'EPUB only']
    ])('words the accepted formats %j as %s', async (acceptedFormats, words) => {
      const row = await mountRow(siteConfiguration({ acceptedFormats }))

      expect(lineTextOf(descriptionsOf(row)[1])).toBe(`${words} · No download size limit`)
    })

    test('words a size limit in megabytes, 1 MB being 1,000,000 bytes', async () => {
      const row = await mountRow(siteConfiguration({ sizeLimit: 20_000_000 }))

      expect(lineTextOf(descriptionsOf(row)[1])).toBe('PDF only · 20 MB')
    })

    test('draws a closed row as an interactive row with a chevron to the right, whose title runs open', async () => {
      const row = await mountRow(siteConfiguration())
      const button = titleButtonOf(row)

      expect(shapesOf(visualsOf(row).at(-1))).toBe(icons['chevron-right'])
      expect(button.hasAttribute('aria-expanded')).toBe(false)
      expect(row.dataset.current).toBe('false')
      button.click()
      expect(reported).toEqual(['open'])
    })

    test('draws a row that opens in place, closed, as collapsed', async () => {
      const row = await mountRow(siteConfiguration(), { opensInPlace: true })

      expect(titleButtonOf(row).getAttribute('aria-expanded')).toBe('false')
      expect(row.querySelector('#configuration-1-panel')).toBeNull()
    })

    test('draws a row open in place as expanded and current, with a chevron down, no lines, and the editor in its ' +
      'panel, named by the title', async () => {
      const configuration = siteConfiguration()
      const row = await mountRow(configuration, { opensInPlace: true, expanded: true, editor: editorFor(configuration) })
      const button = titleButtonOf(row)
      const form = row.querySelector('#configuration-1-panel form')

      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(button.getAttribute('aria-controls')).toBe('configuration-1-panel')
      expect(row.dataset.current).toBe('true')
      expect(shapesOf(visualsOf(row).at(-1))).toBe(icons['chevron-down'])
      expect(descriptionsOf(row)).toHaveLength(0)
      expect(form.closest('[data-controller="yo-configurations--configuration-editor"]').getAttribute('aria-labelledby'))
        .toBe('configuration-1-title')
    })

    test('passes current to the row', async () => {
      const row = await mountRow(defaultConfiguration(), { current: true })

      expect(row.dataset.current).toBe('true')
      expect(row.getAttribute('aria-current')).toBe('true')
      expect(descriptionsOf(row)).toHaveLength(2)
    })

    test('names a site\'s checkbox by its select label, ticks it when selected, and reports a change', async () => {
      const row = await mountRow(siteConfiguration(), { selectLabel: 'Select arxiv.org', selected: true, select: true }, { selecting: true })
      const checkbox = row.querySelector('input[type="checkbox"]')

      expect(row.dataset.selected).toBe('true')
      expect(checkbox.checked).toBe(true)
      expect(row.querySelector('label').textContent.trim()).toBe('Select arxiv.org')
      checkbox.click()
      expect(reported).toEqual([['select', false]])
    })

    test('raises an ArgumentError for an expanded row that does not open in place', () => {
      const configuration = siteConfiguration()
      const error = optionsErrorFor(configuration, { expanded: true, editor: editorFor(configuration) })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('expandedOnlyInPlace')
    })

    test('raises an ArgumentError for an expanded row without its editor', () => {
      const error = optionsErrorFor(siteConfiguration(), { opensInPlace: true, expanded: true })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('editorIsGivenWhenExpanded')
    })

    test.each([
      ['a select label', { selectLabel: 'Select the default' }],
      ['selected', { selected: true }],
      ['a select method', { select: { identifier: Configurations.identifier, method: 'toggleSelection' } }]
    ])('raises an ArgumentError for the default with %s', (_, options) => {
      const error = optionsErrorFor(defaultConfiguration(), options)

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('defaultIsNeverSelected')
    })

    test.each([
      ['defaultName', defaultConfiguration(), { ...WORDS, defaultName: undefined }],
      ['newSite', newSiteConfiguration(), { ...WORDS, newSite: undefined }],
      ['formats.every', defaultConfiguration(), { ...WORDS, formats: { pdf: 'PDF only', epub: 'EPUB only' } }],
      ['formats.pdf', siteConfiguration(), { ...WORDS, formats: { every: 'PDF and EPUB', epub: 'EPUB only' } }],
      ['noLimit', siteConfiguration(), { ...WORDS, noLimit: undefined }],
      ['megabytes', siteConfiguration({ sizeLimit: 20_000_000 }), { ...WORDS, megabytes: undefined }]
    ])('raises an ArgumentError when the words lack %s', (word, configuration, words) => {
      const error = optionsErrorFor(configuration, { words })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('wordsAreGiven')
      expect(error.word).toBe(word)
    })

    test('needs no default\'s name, new site\'s name nor megabytes for a saved site with no limit', () => {
      const { defaultName, newSite, megabytes, ...words } = WORDS

      expect(optionsErrorFor(siteConfiguration(), { words })).toBeUndefined()
    })

    test('needs no formats nor size words for an expanded row, which may hold a refused draft with no format', async () => {
      const configuration = siteConfiguration({ acceptedFormats: [] })
      const { formats, noLimit, ...words } = WORDS
      const row = await mountRow(configuration, { words, opensInPlace: true, expanded: true, editor: editorFor(configuration) })

      expect(row.querySelector('#configuration-1-panel form')).not.toBeNull()
    })

    test('names no site nor folder in its errors (SE-5)', () => {
      const error = optionsErrorFor(siteConfiguration(), { words: { ...WORDS, noLimit: undefined } })

      expect(error.message).not.toContain('arxiv.org')
      expect(error.message).not.toContain('/YoLeo/Papers')
    })
  })
})
