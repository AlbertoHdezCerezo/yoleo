/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { TreeItemController } from '../../../src/components/common/tree_item_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { openPopovers, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const FOLDER = { values: { name: 'folder' } }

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
const books = (values = {}, slots = {}) => item('folder-books', 'Books', { hasChildren: true, ...values }, slots)
const children = [item('folder-novels', 'Novels', { hasChildren: true }), item('folder-poems', 'Poems')]

const rowOf = element => element.querySelector(':scope > [data-controller="yo-common--tree-item-row"]')
const chevronOf = element => rowOf(element).firstElementChild.querySelector('svg')
const groupOf = element => element.querySelector(':scope > [role="group"]')
const childrenOf = element => [...(groupOf(element)?.children ?? [])]
const valueOf = (element, identifier, name) => element.getAttribute(`data-${identifier}-${name}-value`)

// What the item dispatches, as the Tree would hear it.
const dispatched = []
const listenTo = element => ['select', 'expand', 'collapse', 'announce'].forEach(name =>
  element.addEventListener(`yo-common--tree-item:${name}`, event => dispatched.push([name, event.detail.id ?? event.detail.text])))
const press = (target, key) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  dispatched.length = 0
  delete window.HTMLSpanElement.prototype.scrollWidth
  delete window.HTMLSpanElement.prototype.clientWidth
})

describe('TreeItem', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('renders a treeitem li, not chosen, with its level, position and set size, and no look attributes', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Papers'))

      expect(element.localName).toBe('li')
      expect(element.getAttribute('role')).toBe('treeitem')
      expect(element.getAttribute('tabindex')).toBe('-1')
      expect(element.getAttribute('aria-selected')).toBe('false')
      expect(element.getAttribute('aria-level')).toBe('1')
      expect(element.getAttribute('aria-posinset')).toBe('1')
      expect(element.getAttribute('aria-setsize')).toBe('1')
      expect(Object.keys(element.dataset).filter(name => !name.startsWith('yoCommon'))).toEqual(['component', 'controller', 'action'])
    })

    test('chosen, has aria-selected true', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Papers', { selected: true }))

      expect(element.getAttribute('aria-selected')).toBe('true')
    })

    test.each([
      ['without children, has no aria-expanded', {}, null],
      ['with children, closed, has aria-expanded false', { hasChildren: true }, 'false'],
      ['with children, open, has aria-expanded true', { hasChildren: true, expanded: true }, 'true']
    ])('%s', async (_, values, expanded) => {
      const { element } = await mount(TreeItemController, item('folder-books', 'Books', values))

      expect(element.getAttribute('aria-expanded')).toBe(expanded)
    })

    test('renders one TreeItemRow with its choice, level, children and state, and is named by the row\'s label', async () => {
      const { element } = await mount(TreeItemController, books({ selected: true, expanded: true, level: 3 }))
      const row = rowOf(element)

      expect(row.dataset.selected).toBe('true')
      expect(valueOf(row, 'yo-common--tree-item-row', 'level')).toBe('3')
      expect(valueOf(row, 'yo-common--tree-item-row', 'has-children')).toBe('true')
      expect(valueOf(row, 'yo-common--tree-item-row', 'expanded')).toBe('true')
      expect(element.getAttribute('aria-labelledby')).toBe('folder-books-label')
      expect(document.getElementById('folder-books-label').textContent).toBe('Books')
    })

    test('gives its icon the row\'s colours', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Papers'))
      const icon = rowOf(element).querySelector(':scope > svg')

      expect(icon.getAttribute('data-yo-common--icon-name-value')).toBe('folder')
      expect([...icon.classList]).toEqual(expect.arrayContaining(['tw:text-ink-muted', 'tw:group-data-[selected=true]:text-on-ink']))
    })

    test('closed, does not render its children', async () => {
      const { element } = await mount(TreeItemController, books({}, { items: children }))

      expect(groupOf(element)).toBeNull()
      expect(element.textContent).not.toContain('Novels')
    })

    test('open, renders a group named by its label, of TreeItems with the level, position and set size it hands down', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true, level: 2, loadingText: 'Loading folders' }, { items: children }))
      const [novels, poems] = childrenOf(element)

      expect(groupOf(element).getAttribute('aria-labelledby')).toBe('folder-books-label')
      expect(childrenOf(element).map(child => child.dataset.controller)).toEqual(['yo-common--tree-item', 'yo-common--tree-item'])
      expect([novels.getAttribute('aria-level'), novels.getAttribute('aria-posinset'), novels.getAttribute('aria-setsize')]).toEqual(['3', '1', '2'])
      expect([poems.getAttribute('aria-level'), poems.getAttribute('aria-posinset'), poems.getAttribute('aria-setsize')]).toEqual(['3', '2', '2'])
      expect(valueOf(novels, 'yo-common--tree-item', 'loading-text')).toBe('Loading folders')
    })

    test('open with nothing to show yet, renders no group', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }))

      expect(groupOf(element)).toBeNull()
    })

    test('open and loading, shows one row with a spinner and the loading text, in a busy group', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true, loading: true, loadingText: 'Loading folders' }))
      const [row] = childrenOf(element)

      expect(groupOf(element).getAttribute('aria-busy')).toBe('true')
      expect(childrenOf(element)).toHaveLength(1)
      expect(row.getAttribute('role')).toBe('treeitem')
      expect(row.getAttribute('aria-level')).toBe('2')
      expect(row.querySelector('[data-controller="yo-common--spinner"]')).not.toBeNull()
      expect(row.textContent.trim()).toBe('Loading folders')
    })

    test('open with an error, shows one row with the no-access icon and the sentence', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { error: 'The folders could not be read.' }))
      const [row] = childrenOf(element)

      expect(groupOf(element).hasAttribute('aria-busy')).toBe(false)
      expect(childrenOf(element)).toHaveLength(1)
      expect(row.getAttribute('role')).toBe('treeitem')
      expect(row.querySelector('svg').getAttribute('data-yo-common--icon-name-value')).toBe('no-access')
      expect(row.textContent.trim()).toBe('The folders could not be read.')
    })

    test('refuses children without hasChildren', () => {
      const error = errorFrom(() => TreeItemController.render(item('folder-books', 'Books', {}, { items: children })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--tree-item')
    })

    test.each([
      ['a missing id', { slots: { default: 'Books' } }],
      ['a missing name', { id: 'folder-books' }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => TreeItemController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--tree-item')
    })

    // A typed slot's options are refused by its component, as Button's visuals are.
    test.each([
      ['outside the set', { values: { name: 'banana' } }],
      ['given options that are not an Icon\'s', { values: { title: 'Books' } }]
    ])('refuses an icon %s', (_, icon) => {
      const error = errorFrom(() => TreeItemController.render(item('folder-books', 'Books', {}, { icon })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--icon')
    })

    test('with a cut name, shows it in full in a tooltip when the item gets keyboard focus', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Attention Is All You Need and the papers that followed it'))
      // jsdom has no layout: the name, rendered again inside the tooltip, is 300px wide in 120px
      Object.defineProperty(window.HTMLSpanElement.prototype, 'scrollWidth', { configurable: true, get: () => 300 })
      Object.defineProperty(window.HTMLSpanElement.prototype, 'clientWidth', { configurable: true, get: () => 120 })
      FakeResizeObserver.resize(document.getElementById('folder-papers-label'))
      await new Promise(resolve => window.requestAnimationFrame(resolve))
      await nextTick()

      element.focus()

      expect(openPopovers().map(bubble => bubble.textContent)).toEqual(['Attention Is All You Need and the papers that followed it'])
      expect(element.getAttribute('aria-labelledby')).toBe('folder-papers-label')
    })
  })

  describe('#choose', () => {
    test('a click on its row dispatches select with its id', async () => {
      const { element } = await mount(TreeItemController, books())
      listenTo(element)

      rowOf(element).lastElementChild.click()

      expect(dispatched).toEqual([['select', 'folder-books']])
    })

    test('a click on a child\'s row chooses the child, never the item', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      listenTo(element)

      rowOf(childrenOf(element)[1]).click()
      await nextTick()

      expect(dispatched).toEqual([['select', 'folder-poems']])
      expect(element.getAttribute('aria-expanded')).toBe('true')
    })
  })

  describe('#toggle', () => {
    test('a click on the chevron opens the item and dispatches expand, without choosing it', async () => {
      const { element } = await mount(TreeItemController, books({}, { items: children }))
      listenTo(element)

      chevronOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(dispatched).toEqual([['expand', 'folder-books']])
      expect(element.getAttribute('aria-expanded')).toBe('true')
      expect(childrenOf(element)).toHaveLength(2)
    })

    test('a click on the chevron of an open item closes it and dispatches collapse', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      listenTo(element)

      chevronOf(element).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(dispatched).toEqual([['collapse', 'folder-books']])
      expect(element.getAttribute('aria-expanded')).toBe('false')
      expect(groupOf(element)).toBeNull()
    })

    test('a click on a child\'s chevron opens the child, never closes the item', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      listenTo(element)

      chevronOf(childrenOf(element)[0]).dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      await nextTick()

      expect(dispatched).toEqual([['expand', 'folder-novels']])
      expect(element.getAttribute('aria-expanded')).toBe('true')
    })
  })

  describe('#navigate', () => {
    test('Right on a closed item with children opens it and dispatches expand; focus stays', async () => {
      const { element } = await mount(TreeItemController, books({}, { items: children }))
      listenTo(element)
      element.focus()

      press(element, 'ArrowRight')
      await nextTick()

      expect(element.getAttribute('aria-expanded')).toBe('true')
      expect(dispatched).toEqual([['expand', 'folder-books']])
      expect(document.activeElement).toBe(element)
    })

    test('Right on an open item moves focus to its first child', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      element.focus()

      press(element, 'ArrowRight')

      expect(document.activeElement).toBe(childrenOf(element)[0])
    })

    test('Right on an item without children does nothing', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Papers'))
      listenTo(element)
      element.focus()

      press(element, 'ArrowRight')
      await nextTick()

      expect(element.hasAttribute('aria-expanded')).toBe(false)
      expect(dispatched).toEqual([])
      expect(document.activeElement).toBe(element)
    })

    test('Left on an open item closes it and dispatches collapse', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      listenTo(element)
      element.focus()

      press(element, 'ArrowLeft')
      await nextTick()

      expect(element.getAttribute('aria-expanded')).toBe('false')
      expect(dispatched).toEqual([['collapse', 'folder-books']])
    })

    test.each([
      ['a child without children', 1],
      ['a closed child', 0]
    ])('Left on %s moves focus to the item', async (_, index) => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      const child = childrenOf(element)[index]
      child.focus()

      press(child, 'ArrowLeft')
      await nextTick()

      expect(document.activeElement).toBe(element)
      expect(element.getAttribute('aria-expanded')).toBe('true')
    })

    test('Left on its loading row moves focus to the item', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true, loading: true }))
      const [row] = childrenOf(element)
      row.focus()

      press(row, 'ArrowLeft')

      expect(document.activeElement).toBe(element)
    })

    test('Left on a top-level item without children does nothing', async () => {
      const { element } = await mount(TreeItemController, item('folder-papers', 'Papers'))
      element.focus()

      press(element, 'ArrowLeft')

      expect(document.activeElement).toBe(element)
    })

    test('Enter dispatches select with its id', async () => {
      const { element } = await mount(TreeItemController, books())
      listenTo(element)
      element.focus()

      press(element, 'Enter')

      expect(dispatched).toEqual([['select', 'folder-books']])
    })

    test('a key on a child is the child\'s alone', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true }, { items: children }))
      listenTo(element)
      const poems = childrenOf(element)[1]

      press(poems, 'Enter')
      press(poems, 'ArrowRight')
      await nextTick()

      expect(dispatched).toEqual([['select', 'folder-poems']])
      expect(element.getAttribute('aria-expanded')).toBe('true')
    })
  })

  describe('#loadingValue', () => {
    test('when its children start loading while open, asks the tree to announce the loading row', async () => {
      const { element, component } = await mount(TreeItemController, books({ expanded: true, loadingText: 'Loading folders' }))
      listenTo(element)

      component.loadingValue = true
      await nextTick()

      expect(dispatched).toEqual([['announce', 'Loading folders']])
    })

    test('a loading row already there when it connects is not announced', async () => {
      const { element } = await mount(TreeItemController, books({ expanded: true, loading: true, loadingText: 'Loading folders' }))
      listenTo(element)
      await nextTick()

      expect(dispatched).toEqual([])
    })
  })
})
