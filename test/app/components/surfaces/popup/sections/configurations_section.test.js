/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { IDBFactory } from 'fake-indexeddb'
import { render } from 'lit-html'
import { deserialize, serialize } from 'node:v8'
import * as Components from '../../../../../../src/app/components/index.js'
import { BATCH_WORDS, SECTION_WORDS } from '../../../../../../src/app/components/configurations/configurations_words.js'
import { ConfigurationsSectionComponent } from '../../../../../../src/app/components/surfaces/popup/sections/configurations_section_component.js'
import { DeleteManager } from '../../../../../../src/app/managers/configurations/delete_manager.js'
import { ListManager } from '../../../../../../src/app/managers/configurations/list_manager.js'
import { SaveManager } from '../../../../../../src/app/managers/configurations/save_manager.js'
import { ListManager as FoldersListManager } from '../../../../../../src/app/managers/folders/list_manager.js'
import { DownloadConfiguration } from '../../../../../../src/app/models/download_configuration.js'
import { NoAccountError } from '../../../../../../src/app/models/errors.js'
import { BaseModel } from '../../../../../../src/lib/models/index.js'
import { BaseApi } from '../../../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { Database } from '../../../../../../src/lib/storage/index.js'
import { register } from '../../../../../../src/lib/ui_framework/registry.js'
import { stubDialogMethods } from '../../../../../support/dialog.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../../../../support/popover.js'
import { FakeResizeObserver } from '../../../../../support/resize_observer.js'

// jsdom has no structuredClone, which the vault copies records with
globalThis.structuredClone ??= value => deserialize(serialize(value))

const SECTION_ID = 'configurations'
const LIST_ITEM = '[data-controller="yo-ui--list-item"]'
const TOP_LEVEL_FOLDERS = [
  { id: 'books', name: 'Books', path: '/Books', hasChildren: false },
  { id: 'yoleo', name: 'YoLeo', path: '/YoLeo', hasChildren: true }
]

/** Lets the vault, the managers and Stimulus answer: up to 500 turns, as a busy machine needs, until the condition holds. */
const until = (condition, turns = 500) => new Promise(resolve => setTimeout(resolve, 0))
  .then(() => condition() || turns === 0 ? undefined : until(condition, turns - 1))
const settle = () => until(() => false, 20)

/** @type {{ application: Application, container: HTMLElement }[]} */
const mounted = []

/**
 * The section, in the document with every component registered.
 *
 * @param {object} [values] the layout's values: cloudState, item
 * @returns {Promise<{ element: Element, section: ConfigurationsSectionComponent, errors: Error[] }>}
 */
const mountSection = async (values = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  const errors = []
  application.handleError = error => errors.push(error)
  mounted.push({ application, container })
  register(application, Components)
  render(ConfigurationsSectionComponent.render({ id: SECTION_ID, values }), container)
  await application.start()
  const element = container.firstElementChild
  await until(() => element.getAttribute(`data-${ConfigurationsSectionComponent.identifier}-phase-value`) !== 'pending')
  return { element, section: application.getControllerForElementAndIdentifier(element, ConfigurationsSectionComponent.identifier), errors }
}

/**
 * @param {object} values
 * @returns {Promise<DownloadConfiguration>} saved in the vault
 */
const stored = async (values) => {
  const configuration = new DownloadConfiguration(values)
  await configuration.save()
  return configuration
}

const listOf = (element, name) => element.querySelector(`ul[aria-label="${name}"]`)
const rowsOf = (element, name) => [...(listOf(element, name)?.querySelectorAll(LIST_ITEM) ?? [])]
const titlesOf = (element, name) => rowsOf(element, name).map(row => row.querySelector('[id$="-title"]').textContent.trim())
const rowOf = (element, name) => [...rowsOf(element, 'Default'), ...rowsOf(element, 'Sites')]
  .find(row => row.querySelector('[id$="-title"]').textContent.trim() === name)
const titleButtonOf = row => row.querySelector('[id$="-title"]').closest('button')
const editorOf = element => element.querySelector('form')
const fieldOf = (element, name) => element.querySelector(`#${SECTION_ID}-editor-${name}`)
const buttonOf = (element, words) => [...element.querySelectorAll('button')].find(button => button.textContent.trim() === words)
const toastOf = element => element.querySelector('[data-controller~="yo-ui--toast"]')
const valueOf = (element, name) => element.getAttribute(`data-${ConfigurationsSectionComponent.identifier}-${name}-value`)

/** @returns {string | undefined} the id of the row title whose button has the focus */
const focusedTitleId = () => document.activeElement.querySelector('[id$="-title"]')?.id

const type = (input, text) => {
  input.value = text
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
}

let configurations

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
  stubDialogMethods()
})

beforeEach(async () => {
  stubPopoverMethods()
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  configurations = {
    default: await stored({ kind: 'default', folderPath: '/YoLeo' }),
    gutenberg: await stored({ kind: 'site', site: 'gutenberg.org', folderPath: '/Books', acceptedFormats: ['epub'] }),
    arxiv: await stored({ kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', acceptedFormats: ['pdf'] })
  }
  jest.spyOn(FoldersListManager, 'call').mockImplementation(async ({ parentId }) => parentId === null ? TOP_LEVEL_FOLDERS : [])
})

afterEach(() => {
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  jest.restoreAllMocks()
  restorePopoverMethods()
})

describe('ConfigurationsSectionComponent', () => {
  describe('#connect', () => {
    test('lists the configurations: the default in its list, then a row per site, by name', async () => {
      const { element } = await mountSection()

      expect(titlesOf(element, 'Default')).toEqual(['Default'])
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
      expect(element.querySelector('h1').textContent.trim()).toBe('Configurations')
      expect([...element.querySelectorAll('section > div > h2')].map(heading => heading.textContent.trim())).toEqual(['Default', 'Sites'])
    })

    test('names each section by its heading', async () => {
      const { element } = await mountSection()

      ;[...element.querySelectorAll('section[aria-labelledby]')].forEach(section => {
        expect(document.getElementById(section.getAttribute('aria-labelledby')).tagName).toBe('H2')
      })
    })

    test('shows busy lists while it lists', async () => {
      jest.spyOn(ListManager, 'call').mockReturnValue(new Promise(() => {}))
      const container = document.createElement('div')
      document.body.append(container)
      const application = new Application(container)
      mounted.push({ application, container })
      register(application, Components)
      render(ConfigurationsSectionComponent.render({ id: SECTION_ID }), container)
      await application.start()
      await settle()

      expect(listOf(container, 'Default').getAttribute('aria-busy')).toBe('true')
      expect(listOf(container, 'Sites').getAttribute('aria-busy')).toBe('true')
    })

    test('with only the default, shows the no-sites state, whose Add a site opens a new site', async () => {
      await configurations.arxiv.destroy()
      await configurations.gutenberg.destroy()
      const { element } = await mountSection()

      expect(rowsOf(element, 'Sites')).toEqual([])
      buttonOf(element.querySelector('[data-controller~="yo-ui--blankslate"]'), 'Add a site').click()
      await settle()

      expect(titlesOf(element, 'Sites')).toEqual(['New site'])
    })

    test('when listing fails, shows the failed state, whose Try again lists again', async () => {
      const list = jest.spyOn(ListManager, 'call').mockRejectedValueOnce(new Error('The vault could not be read'))
      const { element, errors } = await mountSection()

      expect(valueOf(element, 'phase')).toBe('failed')
      expect(errors).toHaveLength(1)
      expect(listOf(element, 'Sites')).toBeNull()

      buttonOf(element, 'Try again').click()
      await until(() => valueOf(element, 'phase') === 'loaded')

      expect(list).toHaveBeenCalledTimes(2)
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
    })

    test('opens the configuration the layout gives as its item', async () => {
      const { element } = await mountSection({ item: configurations.arxiv.id })

      expect(rowOf(element, 'arxiv.org').contains(editorOf(element))).toBe(true)
      expect(fieldOf(element, 'folder').contains(document.activeElement)).toBe(true)
    })
  })

  describe('#disconnect', () => {
    test('ignores a list that comes after the section left', async () => {
      let answer
      jest.spyOn(ListManager, 'call').mockReturnValue(new Promise(resolve => { answer = resolve }))
      const container = document.createElement('div')
      document.body.append(container)
      const application = new Application(container)
      register(application, Components)
      render(ConfigurationsSectionComponent.render({ id: SECTION_ID }), container)
      await application.start()
      const element = container.firstElementChild
      const section = application.getControllerForElementAndIdentifier(element, ConfigurationsSectionComponent.identifier)
      // the layout switching sections takes the section out of the page
      element.remove()
      await settle()

      answer([configurations.default])
      await settle()

      expect(section.configurationsValue).toEqual([])
      expect(section.phaseValue).toBe('pending')
      application.stop()
      container.remove()
    })
  })

  describe('#toggleOpen', () => {
    test('opens the row in place with its editor, named by its title, the focus on the Folder field', async () => {
      const { element } = await mountSection()
      const row = rowOf(element, 'arxiv.org')
      titleButtonOf(row).click()
      await settle()

      const editor = editorOf(element)
      expect(row.contains(editor)).toBe(true)
      expect(editor.getAttribute('aria-labelledby')).toContain(`${row.id}-title`)
      expect(fieldOf(element, 'folder').contains(document.activeElement)).toBe(true)
    })

    test('lists the folders for the picker', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()

      expect(FoldersListManager.call).toHaveBeenCalledWith({ parentId: null })
      expect(fieldOf(element, 'folder').querySelector('[data-controller~="yo-ui--folder-picker"]').dataset.loading).toBe('false')
    })

    test.each([
      ['no account', new NoAccountError('No account is connected')],
      ['a cloud that can\'t be reached', new BaseApi.CloudError('The cloud could not be reached')]
    ])('with %s, the folder picker is unavailable and keeps the folder', async (_, error) => {
      FoldersListManager.call.mockRejectedValue(error)
      const { element, errors } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()

      const picker = fieldOf(element, 'folder').querySelector('[data-controller~="yo-ui--folder-picker"]')
      expect(picker.dataset.unavailable).toBe('true')
      expect(picker.textContent).toContain('/YoLeo/Papers')
      expect(errors).toEqual([])
    })

    test('while the cloud is not connected, the folder picker is unavailable without asking', async () => {
      const { element } = await mountSection({ cloudState: 'notConnected' })
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()

      expect(FoldersListManager.call).not.toHaveBeenCalled()
      expect(fieldOf(element, 'folder').querySelector('[data-controller~="yo-ui--folder-picker"]').dataset.unavailable).toBe('true')
    })

    test('the open row\'s title closes it, and the focus stays on the title', async () => {
      const { element } = await mountSection()
      const row = rowOf(element, 'arxiv.org')
      titleButtonOf(row).click()
      await settle()
      titleButtonOf(row).click()
      await settle()

      expect(editorOf(element)).toBeNull()
      expect(focusedTitleId()).toBe(`${row.id}-title`)
    })
  })

  describe('#addSite', () => {
    test('opens a new site\'s editor first in the Sites list, with the default\'s folder, the focus on Site', async () => {
      const { element } = await mountSection()
      buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site').click()
      await settle()

      const [first] = rowsOf(element, 'Sites')
      expect(titlesOf(element, 'Sites')).toEqual(['New site', 'arxiv.org', 'gutenberg.org'])
      expect(first.contains(editorOf(element))).toBe(true)
      expect(fieldOf(element, 'site').contains(document.activeElement)).toBe(true)
      expect(fieldOf(element, 'folder').textContent).toContain('/YoLeo')
      expect(buttonOf(editorOf(element), 'Delete')).toBeUndefined()
    })
  })

  describe('#saveConfiguration', () => {
    test('sends the draft with its id: the row shows the new values, the editor closes, and a Toast says it', async () => {
      const save = jest.spyOn(SaveManager, 'call')
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      element.querySelector(`#${SECTION_ID}-editor [role="switch"]`).click()
      await settle()
      type(element.querySelector(`#${SECTION_ID}-editor input[inputmode="numeric"]`), '20')
      buttonOf(editorOf(element), 'Save').click()
      await until(() => editorOf(element) === null)

      expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: configurations.arxiv.id, site: 'arxiv.org', sizeLimit: 20_000_000 }))
      expect((await DownloadConfiguration.find(configurations.arxiv.id)).sizeLimit).toBe(20_000_000)
      expect(rowOf(element, 'arxiv.org').textContent).toContain('20 MB')
      expect(toastOf(element).getAttribute('data-yo-ui--toast-message-value')).not.toBe('')
      expect(toastOf(element).dataset.variant).toBe('success')
      expect(focusedTitleId()).toBe(`${rowOf(element, 'arxiv.org').id}-title`)
    })

    test('sends a new site without an id: it joins the list by name', async () => {
      const save = jest.spyOn(SaveManager, 'call')
      const { element, section } = await mountSection()
      buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site').click()
      await settle()
      type(fieldOf(element, 'site').querySelector('input'), 'Example.org')
      buttonOf(editorOf(element), 'Save').click()
      await until(() => editorOf(element) === null)

      expect(save.mock.calls[0][0]).not.toHaveProperty('id')
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'example.org', 'gutenberg.org'])
      expect(await DownloadConfiguration.forSite('example.org')).not.toBeNull()
      expect(section.statusValue).toBe(SECTION_WORDS.sitesCount(3, 3))
    })

    test('a save that ends after the editor closed still joins the list', async () => {
      const save = SaveManager.call.bind(SaveManager)
      let finish
      jest.spyOn(SaveManager, 'call').mockImplementation(values => new Promise(resolve => { finish = () => resolve(save(values)) }))
      const { element } = await mountSection()
      buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site').click()
      await settle()
      type(fieldOf(element, 'site').querySelector('input'), 'example.org')
      buttonOf(editorOf(element), 'Save').click()
      await settle()
      buttonOf(editorOf(element), 'Cancel').click()
      await settle()
      finish()
      await until(() => titlesOf(element, 'Sites').includes('example.org'))

      expect(editorOf(element)).toBeNull()
      expect(toastOf(element).dataset.variant).toBe('success')
    })

    test('a refused save keeps the editor open, its fields in error invalid, the focus on the first', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      ;[...editorOf(element).querySelectorAll('input[type="checkbox"]')]
        .filter(checkbox => checkbox.checked)
        .forEach(checkbox => checkbox.click())
      await settle()
      buttonOf(editorOf(element), 'Save').click()
      await until(() => valueOf(element, 'errors') !== '[]')

      const checkboxes = [...editorOf(element).querySelectorAll('input[type="checkbox"]')]
      expect(editorOf(element)).not.toBeNull()
      expect(JSON.parse(valueOf(element, 'errors'))).toEqual([{ field: 'acceptedFormats', rule: 'acceptedFormatsAreNotEmpty' }])
      expect(checkboxes.every(checkbox => checkbox.getAttribute('aria-invalid') === 'true' || checkbox.closest('[data-invalid="true"]'))).toBe(true)
      expect(document.activeElement).toBe(checkboxes[0])
      expect((await DownloadConfiguration.find(configurations.arxiv.id)).acceptedFormats).toEqual(['pdf'])
    })

    test('refused again, puts the focus on the first field in error again, and leaves it there', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      ;[...editorOf(element).querySelectorAll('input[type="checkbox"]')]
        .filter(checkbox => checkbox.checked)
        .forEach(checkbox => checkbox.click())
      await settle()
      buttonOf(editorOf(element), 'Save').click()
      await until(() => valueOf(element, 'errors') !== '[]')
      const save = buttonOf(editorOf(element), 'Save')
      save.focus()
      save.click()
      await until(() => document.activeElement !== save)

      const firstCheckbox = editorOf(element).querySelector('input[type="checkbox"]')
      expect(document.activeElement).toBe(firstCheckbox)
      const search = element.querySelector(`#${SECTION_ID}-search input`)
      search.focus()
      type(search, 'a')
      await settle()
      expect(document.activeElement).toBe(search)
    })

    test('a site that has one is refused, and "Edit it instead" opens that site\'s configuration', async () => {
      const { element } = await mountSection()
      buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site').click()
      await settle()
      type(fieldOf(element, 'site').querySelector('input'), 'www.arxiv.org')
      buttonOf(editorOf(element), 'Save').click()
      await until(() => valueOf(element, 'errors') !== '[]')

      expect(fieldOf(element, 'site').contains(document.activeElement)).toBe(true)
      ;[...fieldOf(element, 'site').querySelectorAll('a')].find(link => link.textContent.trim() === 'Edit it instead').click()
      await settle()

      expect(rowOf(element, 'arxiv.org').contains(editorOf(element))).toBe(true)
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
    })

    test('a configuration deleted elsewhere lists again, with a danger Toast', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      await configurations.arxiv.destroy()
      buttonOf(editorOf(element), 'Save').click()
      await until(() => !titlesOf(element, 'Sites').includes('arxiv.org'))

      expect(titlesOf(element, 'Sites')).toEqual(['gutenberg.org'])
      expect(toastOf(element).dataset.variant).toBe('danger')
    })

    test('a save that fails says so in a danger Toast, and keeps the editor', async () => {
      jest.spyOn(SaveManager, 'call').mockRejectedValue(new Error('The vault could not be written'))
      const { element, errors } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      buttonOf(editorOf(element), 'Save').click()
      await settle()

      expect(editorOf(element)).not.toBeNull()
      expect(toastOf(element).dataset.variant).toBe('danger')
      expect(errors).toHaveLength(1)
    })
  })

  describe('#stopEditing', () => {
    test('Cancel closes the editor without saving, and the focus goes back to the row\'s title', async () => {
      const save = jest.spyOn(SaveManager, 'call')
      const { element } = await mountSection()
      const row = rowOf(element, 'arxiv.org')
      titleButtonOf(row).click()
      await settle()
      buttonOf(editorOf(element), 'Cancel').click()
      await settle()

      expect(editorOf(element)).toBeNull()
      expect(save).not.toHaveBeenCalled()
      expect(focusedTitleId()).toBe(`${row.id}-title`)
    })

    test('Cancel on a new site takes it out of the list, and the focus goes back to Add a site', async () => {
      const { element } = await mountSection()
      buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site').click()
      await settle()
      buttonOf(editorOf(element), 'Cancel').click()
      await settle()

      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
      expect(document.activeElement.id).toBe(`${SECTION_ID}-add-site`)
    })
  })

  describe('#chooseFolder', () => {
    test('the folder chosen is the one saved', async () => {
      const save = jest.spyOn(SaveManager, 'call')
      const { element, section } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      section.chooseFolder({ detail: { id: 'books', path: '/Books' } })
      await settle()
      buttonOf(editorOf(element), 'Save').click()
      await until(() => editorOf(element) === null)

      expect(save).toHaveBeenCalledWith(expect.objectContaining({ folderPath: '/Books' }))
    })
  })

  describe('#expandFolder', () => {
    test('lists the folders in the folder opened', async () => {
      const { element, section } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      FoldersListManager.call.mockResolvedValueOnce([{ id: 'papers', name: 'Papers', path: '/YoLeo/Papers', hasChildren: false }])
      section.expandFolder({ detail: { id: 'yoleo' } })
      await settle()

      expect(FoldersListManager.call).toHaveBeenLastCalledWith({ parentId: 'yoleo' })
      expect(Object.keys(section.foldersValue)).toEqual(expect.arrayContaining(['yoleo']))
    })
  })

  describe('#confirm', () => {
    test('the editor\'s Delete asks first; confirmed, the site leaves the list and a Toast says it', async () => {
      const remove = jest.spyOn(DeleteManager, 'call')
      const { element, section } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      buttonOf(editorOf(element), 'Delete').click()
      await settle()

      const dialog = element.querySelector('dialog')
      expect(dialog.open).toBe(true)
      buttonOf(dialog, 'Delete').click()
      await until(() => titlesOf(element, 'Sites').length === 1)

      expect(remove).toHaveBeenCalledWith([configurations.arxiv.id])
      expect(titlesOf(element, 'Sites')).toEqual(['gutenberg.org'])
      expect(editorOf(element)).toBeNull()
      expect(toastOf(element).dataset.variant).toBe('success')
      expect(section.statusValue).toBe(SECTION_WORDS.sitesCount(1, 1))
    })

    test('Keep it deletes nothing', async () => {
      const remove = jest.spyOn(DeleteManager, 'call')
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      buttonOf(editorOf(element), 'Delete').click()
      await settle()
      buttonOf(element.querySelector('dialog'), 'Keep it').click()
      await settle()

      expect(remove).not.toHaveBeenCalled()
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
    })

    test('a site deleted elsewhere since it was listed lists again, with a danger Toast', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      await configurations.arxiv.destroy()
      buttonOf(editorOf(element), 'Delete').click()
      await settle()
      buttonOf(element.querySelector('dialog'), 'Delete').click()
      await until(() => !titlesOf(element, 'Sites').includes('arxiv.org'))

      expect(titlesOf(element, 'Sites')).toEqual(['gutenberg.org'])
      expect(editorOf(element)).toBeNull()
      expect(toastOf(element).dataset.variant).toBe('danger')
    })

    test('a deletion that fails says so in a danger Toast', async () => {
      jest.spyOn(DeleteManager, 'call').mockRejectedValue(new Error('The vault could not be written'))
      const { element, errors } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      buttonOf(editorOf(element), 'Delete').click()
      await settle()
      buttonOf(element.querySelector('dialog'), 'Delete').click()
      await settle()

      expect(toastOf(element).dataset.variant).toBe('danger')
      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
      expect(errors).toHaveLength(1)
    })
  })

  describe('#startSelecting', () => {
    test('hides the default, shows every site\'s checkbox with the first focused, and the selection panel', async () => {
      const { element } = await mountSection()
      buttonOf(element, 'Select').click()
      await settle()

      const checkboxes = [...listOf(element, 'Sites').querySelectorAll('input[type="checkbox"]')]
      expect(listOf(element, 'Default')).toBeNull()
      expect(checkboxes).toHaveLength(2)
      expect(document.activeElement).toBe(checkboxes[0])
      expect(element.querySelector('[data-controller~="yo-ui--selection-panel"]').getAttribute('data-yo-ui--selection-panel-selecting-value')).toBe('true')
      expect(buttonOf(element.querySelector('[data-controller~="yo-layout--section-header"]'), 'Add a site')).toBeUndefined()
    })

    test('closes the open editor', async () => {
      const { element } = await mountSection()
      titleButtonOf(rowOf(element, 'arxiv.org')).click()
      await settle()
      buttonOf(element, 'Select').click()
      await settle()

      expect(editorOf(element)).toBeNull()
    })
  })

  describe('#toggleSelection', () => {
    test('ticks and unticks a site', async () => {
      const { element, section } = await mountSection()
      buttonOf(element, 'Select').click()
      await settle()
      const [first] = listOf(element, 'Sites').querySelectorAll('input[type="checkbox"]')
      first.click()
      await settle()

      expect(section.selectedIdsValue).toEqual([configurations.arxiv.id])

      listOf(element, 'Sites').querySelector('input[type="checkbox"]').click()
      await settle()

      expect(section.selectedIdsValue).toEqual([])
    })
  })

  describe('#selectAll', () => {
    test('ticks every site the search leaves', async () => {
      const { element, section } = await mountSection()
      type(element.querySelector(`#${SECTION_ID}-search input`), 'arx')
      await settle()
      buttonOf(element, 'Select').click()
      await settle()
      section.selectAll()

      expect(section.selectedIdsValue).toEqual([configurations.arxiv.id])
    })
  })

  describe('#escape', () => {
    test('Escape leaves select mode', async () => {
      const { element, section } = await mountSection()
      buttonOf(element, 'Select').click()
      await settle()
      document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await settle()

      expect(section.selectingValue).toBe(false)
      expect(rowsOf(element, 'Default')).toHaveLength(1)
      expect(document.activeElement.id).toBe(`${SECTION_ID}-sites-count-button`)
    })
  })

  describe('#askToDeleteSelected', () => {
    test('asks first; confirmed, deletes the ticked sites and shows BatchStatus with each one not deleted', async () => {
      const gone = await stored({ kind: 'site', site: 'example.org', folderPath: '/Work' })
      const { element, section } = await mountSection()
      await gone.destroy()
      buttonOf(element, 'Select').click()
      await settle()
      section.selectAll()
      await settle()
      section.askToDeleteSelected()
      await settle()

      const dialog = element.querySelector('dialog')
      expect(dialog.open).toBe(true)
      buttonOf(dialog, 'Delete 3').click()
      await until(() => element.querySelector('[data-controller~="yo-ui--batch-status"]') !== null)

      const batch = element.querySelector('[data-controller~="yo-ui--batch-status"]')
      expect(section.selectingValue).toBe(false)
      expect(rowsOf(element, 'Sites')).toEqual([])
      expect(batch.querySelectorAll('[data-controller~="yo-ui--list-item-description"]')).toHaveLength(2)
      expect(batch.textContent).toContain(BATCH_WORDS.alreadyDeleted('example.org'))
      expect(document.activeElement.id).toBe(`${SECTION_ID}-batch-box`)
      expect(section.statusValue).toBe(SECTION_WORDS.sitesCount(0, 0))
    })
  })

  describe('#closeBatchStatus', () => {
    test('BatchStatus goes', async () => {
      const { element, section } = await mountSection()
      buttonOf(element, 'Select').click()
      await settle()
      section.selectAll()
      section.askToDeleteSelected()
      await settle()
      buttonOf(element.querySelector('dialog'), 'Delete 2').click()
      await until(() => element.querySelector('[data-controller~="yo-ui--batch-status"]') !== null)
      section.closeBatchStatus()
      await settle()

      expect(element.querySelector('[data-controller~="yo-ui--batch-status"]')).toBeNull()
    })
  })

  describe('#searchChanged', () => {
    test('keeps the sites whose name holds the query, and says how many', async () => {
      const { element } = await mountSection()
      type(element.querySelector(`#${SECTION_ID}-search input`), 'GUT')
      await settle()

      expect(titlesOf(element, 'Sites')).toEqual(['gutenberg.org'])
      expect(element.querySelector(`#${SECTION_ID}-sites-count`).textContent).toContain('1 of 2 sites')
    })

    test('with no site matching, shows the no-match state', async () => {
      const { element } = await mountSection()
      type(element.querySelector(`#${SECTION_ID}-search input`), 'nothing')
      await settle()

      expect(rowsOf(element, 'Sites')).toEqual([])
      expect(element.querySelector('[data-controller~="yo-ui--blankslate"]')).not.toBeNull()
    })

    test('unticks a selected site the search hides', async () => {
      const { element, section } = await mountSection()
      buttonOf(element, 'Select').click()
      await settle()
      section.selectAll()
      type(element.querySelector(`#${SECTION_ID}-search input`), 'gut')
      await settle()

      expect(section.selectedIdsValue).toEqual([configurations.gutenberg.id])
    })
  })

  describe('#clearSearch', () => {
    test('shows every site again', async () => {
      const { element } = await mountSection()
      type(element.querySelector(`#${SECTION_ID}-search input`), 'nothing')
      await settle()
      buttonOf(element, 'Clear search').click()
      await settle()

      expect(titlesOf(element, 'Sites')).toEqual(['arxiv.org', 'gutenberg.org'])
    })
  })
})
