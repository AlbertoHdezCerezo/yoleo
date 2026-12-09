/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TreeController } from '../../../src/components/common/tree_controller.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const FOLDER = { values: { name: 'folder' } }
const NAME = { aria: { label: 'Folders on your reMarkable' } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const item = (id, name, values = {}, slots = {}) => ({ id, values, slots: { default: name, icon: FOLDER, ...slots } })

/**
 * The sheet's folder picker: My files open, with Books, Papers and YoLeo, then Work. Each folder's extra values and
 * slots are given by id.
 *
 * @param {Record<string, { values?: object, slots?: object }>} [changes]
 */
const folders = (changes = {}) => {
  const folder = (id, name, values = {}, slots = {}) =>
    item(id, name, { ...values, ...changes[id]?.values }, { ...slots, ...changes[id]?.slots })
  return {
    ...NAME,
    values: { loadingText: 'Loading folders' },
    slots: {
      items: [
        folder('folder-root', 'My files', { hasChildren: true, expanded: true }, {
          items: [
            folder('folder-books', 'Books', { hasChildren: true }),
            folder('folder-papers', 'Papers'),
            folder('folder-yoleo', 'YoLeo', { hasChildren: true })
          ]
        }),
        folder('folder-work', 'Work', { hasChildren: true }, {
          items: [folder('folder-ébauches', 'Ébauches'), folder('folder-essays', 'Essays')]
        })
      ]
    }
  }
}

const itemsOf = element => [...element.querySelectorAll('[role="treeitem"]')]
const itemById = id => document.getElementById(id)
const namesOf = element => itemsOf(element).map(treeitem => treeitem.textContent.replace(/\s+/g, ' ').trim().split(' ')[0])
const tabStopsOf = element => itemsOf(element).filter(treeitem => treeitem.getAttribute('tabindex') === '0')
const liveRegionOf = element => element.querySelector('[aria-live]')
const rowOf = treeitem => treeitem.querySelector(':scope > [data-controller="yo-common--tree-item-row"]')
const chevronOf = treeitem => rowOf(treeitem).firstElementChild.querySelector('svg')
const press = (target, key, options = {}) =>
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }))

// A view with a folder picker, as Move will have: it records what the tree reports, and renders again with new data.
const reported = []
class FolderPicker extends BaseComponent {
  static {
    this.identifier = 'yo-test--folder-picker'
    this.prop('tree')
  }

  static template () {
    return TreeController.render({
      ...this.tree,
      actions: {
        select: this.boundMethodToChildComponent('folderChosen'),
        expand: this.boundMethodToChildComponent('folderOpened'),
        collapse: this.boundMethodToChildComponent('folderClosed')
      }
    })
  }

  folderChosen (event) {
    reported.push(['select', event.detail.id])
  }

  folderOpened (event) {
    reported.push(['expand', event.detail.id])
  }

  folderClosed (event) {
    reported.push(['collapse', event.detail.id])
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountPicker = async (tree = folders()) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(FolderPicker.identifier, FolderPicker)
  render(FolderPicker.render({ props: { tree } }), container)
  await application.start()
  return {
    element: container.querySelector('[role="tree"]'),
    renderAgain: async (next) => {
      render(FolderPicker.render({ props: { tree: next } }), container)
      await nextTick()
    }
  }
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
  jest.useRealTimers()
})

describe('Tree', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('renders a named tree ul with one treeitem per item, and groups for open items only', async () => {
      const { element } = await mount(TreeController, folders())

      expect(element.localName).toBe('ul')
      expect(element.getAttribute('role')).toBe('tree')
      expect(element.getAttribute('aria-label')).toBe('Folders on your reMarkable')
      expect(namesOf(element)).toEqual(['My', 'Books', 'Papers', 'YoLeo', 'Work'])
      expect(itemsOf(element).every(treeitem => treeitem.dataset.controller === 'yo-common--tree-item')).toBe(true)
      expect(element.querySelectorAll('ul[role="group"]')).toHaveLength(1)
      expect(itemById('folder-essays')).toBeNull()
    })

    test('hands its items their level, position and set size, and its loading text', async () => {
      const { element } = await mount(TreeController, folders())
      const work = itemById('folder-work')
      const papers = itemById('folder-papers')

      expect([work.getAttribute('aria-level'), work.getAttribute('aria-posinset'), work.getAttribute('aria-setsize')]).toEqual(['1', '2', '2'])
      expect([papers.getAttribute('aria-level'), papers.getAttribute('aria-posinset'), papers.getAttribute('aria-setsize')]).toEqual(['2', '2', '3'])
      expect(itemsOf(element).every(treeitem => treeitem.getAttribute('data-yo-common--tree-item-loading-text-value') === 'Loading folders')).toBe(true)
    })

    test('only the chosen item has aria-selected true', async () => {
      const { element } = await mount(TreeController, folders({ 'folder-papers': { values: { selected: true } } }))

      expect(itemsOf(element).filter(treeitem => treeitem.getAttribute('aria-selected') === 'true')).toEqual([itemById('folder-papers')])
      expect(itemsOf(element).every(treeitem => treeitem.hasAttribute('aria-selected'))).toBe(true)
    })

    test.each([
      ['the chosen item', { 'folder-papers': { values: { selected: true } } }, 'folder-papers'],
      ['the first item when none is chosen', {}, 'folder-root'],
      ['the first item when the chosen one is inside a closed item', { 'folder-essays': { values: { selected: true } } }, 'folder-root']
    ])('is one Tab stop: %s', async (_, changes, id) => {
      const { element } = await mount(TreeController, folders(changes))

      expect(tabStopsOf(element)).toEqual([itemById(id)])
      expect(itemsOf(element).filter(treeitem => treeitem.getAttribute('tabindex') !== '0')
        .every(treeitem => treeitem.getAttribute('tabindex') === '-1')).toBe(true)
    })

    test('has an empty polite live region at rest', async () => {
      const { element } = await mount(TreeController, folders())

      expect(liveRegionOf(element).getAttribute('aria-live')).toBe('polite')
      expect(liveRegionOf(element).textContent).toBe('')
    })

    test.each([
      ['a missing name', { slots: { items: [item('folder-root', 'My files')] } }, 'yo-common--tree'],
      ['missing items', { ...NAME }, 'yo-common--tree'],
      ['items that are not TreeItem options', { ...NAME, slots: { items: [{ values: { name: 'folder' } }] } }, 'yo-common--tree-item']
    ])('refuses %s', (_, args, component) => {
      const error = errorFrom(() => TreeController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe(component)
    })

    test('accepts aria-labelledby as its name', () => {
      expect(() => TreeController.render({ aria: { labelledby: 'folder-label' }, slots: { items: [item('folder-root', 'My files')] } })).not.toThrow()
    })

    test('rendered again with the children, replaces the loading row, and focus on it moves to the first child', async () => {
      const { renderAgain } = await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      itemById('folder-yoleo').focus()
      press(document.activeElement, 'ArrowDown')

      await renderAgain(folders({
        'folder-yoleo': { values: { expanded: true }, slots: { items: [item('folder-notes', 'Notes'), item('folder-drafts', 'Drafts')] } }
      }))

      expect(itemById('folder-yoleo').querySelector('[aria-busy]')).toBeNull()
      expect(document.activeElement.id).toBe('folder-notes')
      expect(document.activeElement.getAttribute('tabindex')).toBe('0')
    })

    test('rendered again with the children while focus is on the error row, moves focus to the first child', async () => {
      const { renderAgain } = await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true }, slots: { error: 'YoLeo could not be read.' } } }))
      itemById('folder-yoleo').focus()
      press(document.activeElement, 'ArrowDown')

      await renderAgain(folders({ 'folder-yoleo': { values: { expanded: true }, slots: { items: [item('folder-notes', 'Notes')] } } }))

      expect(document.activeElement.id).toBe('folder-notes')
    })

    test('rendered again with the children after focus left the tree, leaves focus where it is and moves the Tab stop', async () => {
      const { element, renderAgain } = await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      const outside = document.createElement('button')
      element.parentElement.after(outside)
      itemById('folder-yoleo').focus()
      press(document.activeElement, 'ArrowDown')
      outside.focus()

      await renderAgain(folders({ 'folder-yoleo': { values: { expanded: true }, slots: { items: [item('folder-notes', 'Notes')] } } }))

      expect(document.activeElement).toBe(outside)
      expect(tabStopsOf(element)).toEqual([itemById('folder-notes')])
    })

    test('rendered again with the same ids, keeps the items\' elements and the focus', async () => {
      const { renderAgain } = await mountPicker()
      const papers = itemById('folder-papers')
      papers.focus()

      await renderAgain(folders({ 'folder-papers': { values: { selected: true } } }))

      expect(itemById('folder-papers')).toBe(papers)
      expect(document.activeElement).toBe(papers)
    })

    test('rendered again without the focused top-level item, gives the Tab stop and the focus to the item now last there', async () => {
      const { element, renderAgain } = await mountPicker()
      itemById('folder-work').focus()
      const withoutWork = folders()
      withoutWork.slots.items = withoutWork.slots.items.slice(0, 1)

      await renderAgain(withoutWork)

      expect(itemById('folder-work')).toBeNull()
      expect(tabStopsOf(element)).toEqual([itemById('folder-root')])
      expect(document.activeElement.id).toBe('folder-root')
    })

    test('rendered again with an item closed over a focused grandchild, gives the Tab stop and the focus to that item', async () => {
      const grandchild = item('folder-sonnets', 'Sonnets')
      const books = expanded => ({
        'folder-books': { values: { expanded }, slots: { items: [item('folder-poetry', 'Poetry', { hasChildren: true, expanded: true }, { items: [grandchild] })] } }
      })
      const { element, renderAgain } = await mountPicker(folders(books(true)))
      itemById('folder-sonnets').focus()

      await renderAgain(folders(books(false)))

      expect(tabStopsOf(element)).toEqual([itemById('folder-books')])
      expect(document.activeElement.id).toBe('folder-books')
    })

    test('rendered again without the focused child, gives the Tab stop and the focus to its parent', async () => {
      const { element, renderAgain } = await mountPicker()
      itemById('folder-yoleo').focus()
      const withoutYoleo = folders()
      const root = withoutYoleo.slots.items[0]
      root.slots.items = root.slots.items.slice(0, 2)

      await renderAgain(withoutYoleo)

      expect(itemById('folder-yoleo')).toBeNull()
      expect(tabStopsOf(element)).toEqual([itemById('folder-root')])
      expect(document.activeElement.id).toBe('folder-root')
    })

    test('rendered again with the focused item\'s parent closed, moves focus to the parent', async () => {
      const { element, renderAgain } = await mountPicker()
      itemById('folder-papers').focus()

      await renderAgain(folders({ 'folder-root': { values: { expanded: false } } }))

      expect(document.activeElement.id).toBe('folder-root')
      expect(tabStopsOf(element)).toEqual([itemById('folder-root')])
    })
  })

  describe('#navigate', () => {
    test('Down and Up move between visible items, without opening or closing any, and do nothing at the ends', async () => {
      const { element } = await mount(TreeController, folders())
      itemById('folder-root').focus()

      press(document.activeElement, 'ArrowUp')
      expect(document.activeElement.id).toBe('folder-root')
      press(document.activeElement, 'ArrowDown')
      press(document.activeElement, 'ArrowDown')
      expect(document.activeElement.id).toBe('folder-papers')
      press(document.activeElement, 'ArrowDown')
      press(document.activeElement, 'ArrowDown')
      expect(document.activeElement.id).toBe('folder-work')
      press(document.activeElement, 'ArrowDown')
      expect(document.activeElement.id).toBe('folder-work')
      press(document.activeElement, 'ArrowUp')
      expect(document.activeElement.id).toBe('folder-yoleo')
      await nextTick()
      expect(itemById('folder-work').getAttribute('aria-expanded')).toBe('false')
      expect(element.querySelectorAll('ul[role="group"]')).toHaveLength(1)
    })

    test('Home and End move to the first and the last visible item', async () => {
      await mount(TreeController, folders())
      itemById('folder-papers').focus()

      press(document.activeElement, 'End')
      expect(document.activeElement.id).toBe('folder-work')
      press(document.activeElement, 'Home')
      expect(document.activeElement.id).toBe('folder-root')
    })

    test('reaches a loading row with Down', async () => {
      await mount(TreeController, folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      itemById('folder-yoleo').focus()

      press(document.activeElement, 'ArrowDown')

      expect(document.activeElement.textContent.trim()).toBe('Loading folders')
    })

    test('typing a letter moves to the next item whose name starts with it, wrapping round', async () => {
      await mount(TreeController, folders({ 'folder-work': { values: { expanded: true } } }))
      itemById('folder-papers').focus()

      press(document.activeElement, 'e', { key: 'e' })
      expect(document.activeElement.id).toBe('folder-ébauches')
      jest.useFakeTimers()
      jest.advanceTimersByTime(600)
      press(document.activeElement, 'e')
      expect(document.activeElement.id).toBe('folder-essays')
      jest.advanceTimersByTime(600)
      press(document.activeElement, 'B')
      expect(document.activeElement.id).toBe('folder-books')
    })

    test('letters typed within 500 ms add up; after a pause they start a new name', async () => {
      await mount(TreeController, folders())
      jest.useFakeTimers()
      itemById('folder-root').focus()

      press(document.activeElement, 'm')
      expect(document.activeElement.id).toBe('folder-root')
      jest.advanceTimersByTime(400)
      press(document.activeElement, 'y')
      jest.advanceTimersByTime(400)
      press(document.activeElement, ' ')
      jest.advanceTimersByTime(400)
      press(document.activeElement, 'f')
      expect(document.activeElement.id).toBe('folder-root')
      jest.advanceTimersByTime(600)
      press(document.activeElement, 'y')
      expect(document.activeElement.id).toBe('folder-yoleo')
    })

    test('a space alone does not start a name', async () => {
      await mount(TreeController, folders())
      itemById('folder-root').focus()

      press(document.activeElement, ' ')

      expect(document.activeElement.id).toBe('folder-root')
    })

    test('a key with a modifier is left to the browser', async () => {
      await mount(TreeController, folders())
      itemById('folder-root').focus()

      press(document.activeElement, 'ArrowDown', { altKey: true })

      expect(document.activeElement.id).toBe('folder-root')
    })

    test('after a failure, closing and opening the item again dispatches expand again, the retry', async () => {
      await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true }, slots: { error: 'YoLeo could not be read.' } } }))
      const yoleo = itemById('folder-yoleo')
      yoleo.focus()

      press(yoleo, 'ArrowLeft')
      await nextTick()
      press(yoleo, 'ArrowRight')
      await nextTick()

      expect(reported).toEqual([['collapse', 'folder-yoleo'], ['expand', 'folder-yoleo']])
      expect(yoleo.textContent).toContain('YoLeo could not be read.')
    })

    test('while one level loads, the rest of the tree keeps working', async () => {
      await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      itemById('folder-root').focus()

      press(document.activeElement, 'End')
      press(document.activeElement, 'Enter')

      expect(document.activeElement.id).toBe('folder-work')
      expect(reported).toEqual([['select', 'folder-work']])
    })
  })

  describe('#trackFocus', () => {
    test('the focused item becomes the one Tab stop', async () => {
      const { element } = await mount(TreeController, folders())

      itemById('folder-yoleo').focus()

      expect(tabStopsOf(element)).toEqual([itemById('folder-yoleo')])
    })
  })

  describe('#select, #expand and #collapse', () => {
    test('the items\' events reach the caller\'s methods with the item\'s id, from any level', async () => {
      await mountPicker()

      rowOf(itemById('folder-work')).click()
      rowOf(itemById('folder-papers')).click()
      chevronOf(itemById('folder-work')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      itemById('folder-root').focus()
      press(itemById('folder-root'), 'ArrowLeft')
      await nextTick()

      expect(reported).toEqual([
        ['select', 'folder-work'],
        ['select', 'folder-papers'],
        ['expand', 'folder-work'],
        ['collapse', 'folder-root']
      ])
    })

    test('a click on the chevron only opens or closes', async () => {
      await mountPicker()

      chevronOf(itemById('folder-root')).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(reported).toEqual([['collapse', 'folder-root']])
    })

    test('Enter on the focused item chooses it; the caller marks it selected on its next render', async () => {
      const { element, renderAgain } = await mountPicker()
      itemById('folder-yoleo').focus()

      press(document.activeElement, 'Enter')
      await renderAgain(folders({ 'folder-yoleo': { values: { selected: true } } }))

      expect(reported).toEqual([['select', 'folder-yoleo']])
      expect(element.querySelector('[aria-selected="true"]').id).toBe('folder-yoleo')
    })
  })

  describe('#announce', () => {
    test('when an item starts loading, the live region says the loading text', async () => {
      const { element, renderAgain } = await mountPicker()

      await renderAgain(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))

      expect(liveRegionOf(element).textContent).toBe('Loading folders')
    })

    test('says each loading, even with the same words: the region is cleared once a loading row goes', async () => {
      const { element, renderAgain } = await mountPicker()

      await renderAgain(folders({ 'folder-books': { values: { expanded: true, loading: true } } }))
      expect(liveRegionOf(element).textContent).toBe('Loading folders')
      await renderAgain(folders({ 'folder-books': { values: { expanded: true }, slots: { items: [item('folder-novels', 'Novels')] } } }))
      expect(liveRegionOf(element).textContent).toBe('')
      await renderAgain(folders({
        'folder-books': { values: { expanded: true }, slots: { items: [item('folder-novels', 'Novels')] } },
        'folder-work': { values: { expanded: true, loading: true } }
      }))
      expect(liveRegionOf(element).textContent).toBe('Loading folders')
    })

    test('says nothing for a loading row already there when the tree connects', async () => {
      const { element } = await mountPicker(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      await nextTick()

      expect(liveRegionOf(element).textContent).toBe('')
    })

    test('when loading fails, the live region says the error', async () => {
      const { element, renderAgain } = await mountPicker()

      await renderAgain(folders({ 'folder-yoleo': { values: { expanded: true, loading: true } } }))
      await renderAgain(folders({ 'folder-yoleo': { values: { expanded: true }, slots: { error: 'YoLeo could not be read.' } } }))

      expect(liveRegionOf(element).textContent).toBe('YoLeo could not be read.')
    })
  })
})
