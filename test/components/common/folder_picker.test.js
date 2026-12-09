/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { FolderPickerController, PickerFolder } from '../../../src/components/common/folder_picker_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { isPopoverOpen, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const HINT = 'Only folders are listed, never your documents.'

// Stimulus reports value changes from a MutationObserver; the browser fires toggle events in a task of their own.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

/** @returns {PickerFolder[]} My files, with Books (not listed yet), Papers and YoLeo › Papers */
const sheetFolders = () => [
  new PickerFolder({
    id: 'root',
    name: 'My files',
    path: '/',
    children: [
      new PickerFolder({ id: 'books', name: 'Books', path: '/Books', hasChildren: true }),
      new PickerFolder({ id: 'papers', name: 'Papers', path: '/Papers', children: [] }),
      new PickerFolder({
        id: 'yoleo',
        name: 'YoLeo',
        path: '/YoLeo',
        children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
      })
    ]
  })
]

/** The New download field: /YoLeo chosen. */
const field = (changes = {}) => ({
  id: 'folder',
  ...changes,
  values: { path: '/YoLeo', selectedId: 'yoleo', label: 'Folder', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders', ...changes.values },
  props: { folders: sheetFolders(), ...changes.props },
  slots: { hint: HINT, ...changes.slots }
})

/** The tree of the Move dialog: nothing chosen. */
const tree = (changes = {}) => field({ presentation: 'tree', values: { label: '', path: '', selectedId: '' }, ...changes })

const buttonOf = element => element.querySelector('button')
const popoverOf = element => element.querySelector('[popover]')
const treeOf = element => element.querySelector('[role="tree"]')
const itemOf = (element, id) => element.querySelector(`#${element.id}-folder-${id}`)
const rowOf = treeitem => treeitem.querySelector(':scope > [data-controller="yo-common--tree-item-row"]')
const chevronOf = treeitem => rowOf(treeitem).firstElementChild.querySelector('svg')
const namesOf = element => [...element.querySelectorAll('[role="treeitem"][aria-labelledby]')]
  .map(item => document.getElementById(item.getAttribute('aria-labelledby')).textContent.trim())
const press = (target, key) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

/** @returns {CustomEvent[]} the events of that picker action, recorded from now on */
const record = (element, action) => {
  const events = []
  element.addEventListener(`yo-common--folder-picker:${action}`, event => events.push(event))
  return events
}

/** Mounts a field and opens its popover from the button. */
const mountOpen = async (args) => {
  const mounted = await mount(FolderPickerController, args)
  buttonOf(mounted.element).click()
  await nextTick()
  return mounted
}

describe('FolderPicker', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })
  beforeEach(stubPopoverMethods)
  afterEach(restorePopoverMethods)
  // stopping a test's application doesn't disconnect its components: focus left in one would leak into the next
  afterEach(() => document.activeElement?.blur())

  describe('constructor', () => {
    test.each([
      ['without a hint', field({ slots: { hint: undefined } })],
      ['without a tree label', field({ values: { treeLabel: '' } })],
      ['as a field without a label or an input id', field({ values: { label: '' } })],
      ['unavailable without a message', field({ unavailable: true })]
    ])('%s raises an ArgumentError', (_, args) => {
      const error = errorFrom(() => FolderPickerController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--folder-picker')
    })

    test('as a tree, needs no label', () => {
      expect(() => FolderPickerController.render(tree())).not.toThrow()
    })

    test('as a field named by FormControl, needs no label', () => {
      expect(() => FolderPickerController.render(field({ values: { label: '', inputId: 'folder-input' } }))).not.toThrow()
    })
  })

  describe('.render', () => {
    test('a field renders the button with the path, pointing at the tree in a closed popover', async () => {
      const { element } = await mount(FolderPickerController, field())
      const button = buttonOf(element)

      expect(button.textContent.trim()).toBe('/YoLeo')
      expect(button.title).toBe('/YoLeo')
      expect(button.getAttribute('aria-label')).toBe('Folder: /YoLeo')
      expect(button.hasAttribute('aria-labelledby')).toBe(false)
      expect(button.getAttribute('aria-haspopup')).toBe('tree')
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-controls')).toBe(treeOf(element).id)
      expect(button.getAttribute('popovertarget')).toBe(popoverOf(element).id)
      expect(isPopoverOpen(popoverOf(element))).toBe(false)
    })

    test('a tree renders the folders named by the tree label and described by the hint, with no button', async () => {
      const { element } = await mount(FolderPickerController, tree())
      const treeElement = treeOf(element)

      expect(buttonOf(element)).toBeNull()
      expect(popoverOf(element)).toBeNull()
      expect(treeElement.getAttribute('aria-label')).toBe('Folders on your reMarkable')
      expect(document.getElementById(treeElement.getAttribute('aria-describedby')).textContent).toBe(HINT)
      expect(namesOf(element)).toEqual(['My files', 'Books', 'Papers', 'YoLeo'])
    })

    test('opens the folders above the chosen one and marks it', async () => {
      const { element } = await mount(FolderPickerController, tree({ values: { selectedId: 'yoleo-papers' } }))

      expect(namesOf(element)).toEqual(['My files', 'Books', 'Papers', 'YoLeo', 'Papers'])
      expect(itemOf(element, 'yoleo').getAttribute('aria-expanded')).toBe('true')
      expect(itemOf(element, 'yoleo-papers').getAttribute('aria-selected')).toBe('true')
    })

    test('a folder with children not listed yet shows the loading row when opened', async () => {
      const { element } = await mount(FolderPickerController, tree())
      chevronOf(itemOf(element, 'books')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(itemOf(element, 'books').textContent).toContain('Loading folders')
    })

    test('loading shows the top level open with its loading row', async () => {
      const { element } = await mount(FolderPickerController, tree({
        loading: true,
        props: { folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', hasChildren: true })] }
      }))

      expect(itemOf(element, 'root').getAttribute('aria-expanded')).toBe('true')
      expect(itemOf(element, 'root').textContent).toContain('Loading folders')
    })

    test('the input id and description land on the button; required is accepted, since ARIA allows no aria-required on a button', async () => {
      const { element } = await mount(FolderPickerController, field({ values: { label: '', inputId: 'folder-input', describedby: 'folder-caption', required: true } }))
      const button = buttonOf(element)

      expect(button.id).toBe('folder-input')
      expect(button.getAttribute('aria-describedby')).toBe('folder-caption')
      expect(button.hasAttribute('aria-required')).toBe(false)
      expect(button.hasAttribute('aria-label')).toBe(false)
    })

    test('labelledby names the button by that element and the path after it', async () => {
      const { element } = await mount(FolderPickerController, field({ values: { label: '', inputId: 'folder-input', labelledby: 'folder-label' } }))
      const button = buttonOf(element)

      expect(button.getAttribute('aria-labelledby')).toBe('folder-label folder-path')
      expect(document.getElementById('folder-path').textContent).toBe('/YoLeo')
      expect(button.hasAttribute('aria-label')).toBe(false)
    })

    test('invalid marks the button', async () => {
      const { element } = await mount(FolderPickerController, field({ invalid: true }))

      expect(element.dataset.invalid).toBe('true')
      expect(buttonOf(element).getAttribute('aria-invalid')).toBe('true')
    })

    test('inactive keeps the button in the Tab order, aria-disabled, and does not open', async () => {
      const { element } = await mount(FolderPickerController, field({ inactive: true }))
      const button = buttonOf(element)
      button.click()
      await nextTick()

      expect(element.dataset.inactive).toBe('true')
      expect(button.getAttribute('aria-disabled')).toBe('true')
      expect(button.hasAttribute('disabled')).toBe(false)
      expect(button.hasAttribute('popovertarget')).toBe(false)
      expect(isPopoverOpen(popoverOf(element))).toBe(false)
    })

    test('inactive, it is not marked invalid', async () => {
      const { element } = await mount(FolderPickerController, field({ inactive: true, invalid: true }))

      expect(buttonOf(element).hasAttribute('aria-invalid')).toBe(false)
    })

    test('unavailable keeps the path, shows the message describing the button, and does not open', async () => {
      const message = 'Your reMarkable can\'t be reached, so its folders can\'t be listed.'
      const { element } = await mount(FolderPickerController, field({ unavailable: true, values: { describedby: 'folder-caption' }, slots: { unavailableMessage: message } }))
      const button = buttonOf(element)
      button.click()
      await nextTick()

      expect(button.textContent.trim()).toBe('/YoLeo')
      expect(button.hasAttribute('popovertarget')).toBe(false)
      expect(button.hasAttribute('aria-expanded')).toBe(false)
      expect(button.querySelector('svg')).toBeNull()
      const [caption, messageId] = button.getAttribute('aria-describedby').split(' ')
      expect(caption).toBe('folder-caption')
      expect(document.getElementById(messageId).textContent.trim()).toBe(message)
      expect(document.getElementById(messageId).dataset.variant).toBe('attention')
      expect(popoverOf(element)).toBeNull()
    })
  })

  describe('#toggled', () => {
    test('pressing the button opens the popover with focus on the chosen folder', async () => {
      const { element, component } = await mountOpen(field())

      expect(isPopoverOpen(popoverOf(element))).toBe(true)
      expect(component.openValue).toBe(true)
      expect(buttonOf(element).getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(itemOf(element, 'yoleo'))
    })

    test('with nothing chosen, focuses the first folder', async () => {
      const { element } = await mountOpen(field({ values: { selectedId: '' } }))

      expect(document.activeElement).toBe(itemOf(element, 'root'))
    })

    test('closed with focus lost on the page, gives focus back to the button', async () => {
      const { element } = await mountOpen(field())
      document.activeElement.blur()
      popoverOf(element).hidePopover()
      await nextTick()

      expect(document.activeElement).toBe(buttonOf(element))
      expect(buttonOf(element).getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe('#openValueChanged', () => {
    test('open: true from the caller opens the popover', async () => {
      const { element } = await mount(FolderPickerController, field({ values: { open: true } }))
      await nextTick()

      expect(isPopoverOpen(popoverOf(element))).toBe(true)
      expect(document.activeElement).toBe(itemOf(element, 'yoleo'))
    })
  })

  describe('#choose', () => {
    test('choosing a folder runs choose with its id and path, closes the popover and gives focus back to the button', async () => {
      const { element } = await mountOpen(field())
      const chosen = record(element, 'choose')
      rowOf(itemOf(element, 'papers')).click()
      await nextTick()

      expect(chosen.map(event => event.detail)).toEqual([{ id: 'papers', path: '/Papers' }])
      expect(isPopoverOpen(popoverOf(element))).toBe(false)
      expect(document.activeElement).toBe(buttonOf(element))
      expect(buttonOf(element).textContent.trim()).toBe('/Papers')
      expect(itemOf(element, 'papers').getAttribute('aria-selected')).toBe('true')
    })

    test('in a field named by labelledby, the name follows the choice: the path it ends with is the chosen one', async () => {
      const { element } = await mountOpen(field({ values: { label: '', inputId: 'folder-input', labelledby: 'folder-label' } }))
      rowOf(itemOf(element, 'papers')).click()
      await nextTick()
      const [, pathId] = buttonOf(element).getAttribute('aria-labelledby').split(' ')

      expect(document.getElementById(pathId).textContent).toBe('/Papers')
    })

    test('Enter on a folder chooses it', async () => {
      const { element } = await mountOpen(field())
      const chosen = record(element, 'choose')
      press(itemOf(element, 'books'), 'Enter')
      await nextTick()

      expect(chosen.map(event => event.detail)).toEqual([{ id: 'books', path: '/Books' }])
    })

    test('choosing the folder that held the choice, or one outside it, leaves it open', async () => {
      const { element } = await mount(FolderPickerController, tree({ values: { selectedId: 'yoleo-papers' } }))
      rowOf(itemOf(element, 'yoleo')).click()
      await nextTick()

      expect(itemOf(element, 'yoleo').getAttribute('aria-expanded')).toBe('true')

      rowOf(itemOf(element, 'papers')).click()
      await nextTick()

      expect(itemOf(element, 'yoleo').getAttribute('aria-expanded')).toBe('true')
      expect(itemOf(element, 'papers').getAttribute('aria-selected')).toBe('true')
    })

    test('a folder the user closed stays closed after the next choice', async () => {
      const { element } = await mount(FolderPickerController, tree({ values: { selectedId: 'yoleo-papers' } }))
      chevronOf(itemOf(element, 'yoleo')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()
      rowOf(itemOf(element, 'papers')).click()
      await nextTick()

      expect(itemOf(element, 'yoleo').getAttribute('aria-expanded')).toBe('false')
    })

    test('in a tree, marks the folder chosen', async () => {
      const { element } = await mount(FolderPickerController, tree())
      const chosen = record(element, 'choose')
      rowOf(itemOf(element, 'yoleo')).click()
      await nextTick()

      expect(chosen.map(event => event.detail)).toEqual([{ id: 'yoleo', path: '/YoLeo' }])
      expect(itemOf(element, 'yoleo').getAttribute('aria-selected')).toBe('true')
    })
  })

  describe('#dismiss', () => {
    test('Escape closes the popover without choosing and gives focus back to the button', async () => {
      const { element } = await mountOpen(field())
      const chosen = record(element, 'choose')
      press(document.activeElement, 'Escape')
      await nextTick()

      expect(isPopoverOpen(popoverOf(element))).toBe(false)
      expect(document.activeElement).toBe(buttonOf(element))
      expect(chosen).toEqual([])
      expect(buttonOf(element).textContent.trim()).toBe('/YoLeo')
    })

    test('Tab closes the popover', async () => {
      const { element } = await mountOpen(field())
      press(document.activeElement, 'Tab')
      await nextTick()

      expect(isPopoverOpen(popoverOf(element))).toBe(false)
    })
  })

  describe('#requestExpand', () => {
    const openBooks = async (element) => {
      chevronOf(itemOf(element, 'books')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()
    }

    test('opening a folder whose children are not listed runs expand with its id, once', async () => {
      const { element } = await mount(FolderPickerController, tree())
      const expanded = record(element, 'expand')
      await openBooks(element)
      await openBooks(element)
      await openBooks(element)

      expect(expanded.map(event => event.detail)).toEqual([{ id: 'books' }])
    })

    test('opening a folder whose children are listed runs nothing', async () => {
      const { element } = await mount(FolderPickerController, tree())
      const expanded = record(element, 'expand')
      chevronOf(itemOf(element, 'yoleo')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(expanded).toEqual([])
    })

    test('rendered again with the listed children, shows them in place of the loading row', async () => {
      const { element } = await mount(FolderPickerController, tree())
      await openBooks(element)
      const folders = sheetFolders()
      folders[0].children[0] = new PickerFolder({
        id: 'books',
        name: 'Books',
        path: '/Books',
        children: [new PickerFolder({ id: 'novels', name: 'Novels', path: '/Books/Novels', children: [] })]
      })
      render(FolderPickerController.render(tree({ props: { folders } })), element.parentElement)
      await nextTick()

      expect(itemOf(element, 'books').textContent).not.toContain('Loading folders')
      expect(namesOf(element)).toEqual(['My files', 'Books', 'Novels', 'Papers', 'YoLeo'])
    })
  })
})

describe('PickerFolder', () => {
  describe('constructor', () => {
    test('has children once they are listed and some exist', () => {
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A', children: [] }).hasChildren).toBe(false)
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A', children: sheetFolders() }).hasChildren).toBe(true)
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A' }).hasChildren).toBe(false)
    })
  })

  describe('#awaitsChildren', () => {
    test('is true for a folder that has children not listed yet', () => {
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A', hasChildren: true }).awaitsChildren).toBe(true)
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A', children: sheetFolders() }).awaitsChildren).toBe(false)
      expect(new PickerFolder({ id: 'a', name: 'A', path: '/A' }).awaitsChildren).toBe(false)
    })
  })

  describe('#find', () => {
    test('finds itself or a folder inside it at any depth', () => {
      const [root] = sheetFolders()

      expect(root.find('root')).toBe(root)
      expect(root.find('yoleo-papers').path).toBe('/YoLeo/Papers')
      expect(root.find('elsewhere')).toBeUndefined()
    })
  })

  describe('#contains', () => {
    test('is true for a folder inside it at any depth, not for itself', () => {
      const [root] = sheetFolders()

      expect(root.contains('yoleo-papers')).toBe(true)
      expect(root.contains('root')).toBe(false)
      expect(root.find('papers').contains('yoleo-papers')).toBe(false)
    })
  })
})
