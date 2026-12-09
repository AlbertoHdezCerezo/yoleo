/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TreeItemRowComponent } from '../../../../src/lib/ui_framework/components/tree_item_row_component.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const NAME = { slots: { default: 'Papers' } }
const UNSELECTED_LOOK = ['tw:text-ink', 'tw:hover:bg-sunk', 'tw:[li:focus-visible>&]:outline-edge']
const SELECTED_LOOK = ['tw:bg-ink', 'tw:text-on-ink', 'tw:font-semibold', 'tw:[li:focus-visible>&]:outline-on-ink']

// Stimulus reports value changes from a MutationObserver; the row measures its name on the next frame.
const nextTick = () => new Promise(resolve => setTimeout(resolve))
const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(resolve))

/**
 * Stands in for the layout: a name's content is `content` px wide in `room` px, for every span (the label is
 * rendered again when the tooltip wraps it), and its row is told so.
 *
 * @param {Element} row
 * @param {{ content: number, room: number }} widths
 */
const measureName = async (row, { content, room }) => {
  Object.defineProperty(window.HTMLSpanElement.prototype, 'scrollWidth', { configurable: true, get: () => content })
  Object.defineProperty(window.HTMLSpanElement.prototype, 'clientWidth', { configurable: true, get: () => room })
  FakeResizeObserver.resize(labelOf(row))
  await nextFrame()
  await nextTick()
}
const tooltipOf = element => element.querySelector('[data-controller="yo-ui--tooltip"]')

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const disclosureOf = element => element.firstElementChild
const chevronNameOf = element => disclosureOf(element).querySelector('svg')?.getAttribute('data-yo-ui--icon-name-value')
const labelOf = element => element.querySelector('[data-yo-ui--tree-item-row-target="label"]')

// The row's item, as TreeItem is: a treeitem of a roving tabindex, which records what the row reports.
const reported = []
class Item extends BaseComponent {
  static {
    this.identifier = 'yo-test--item'
    this.defaultTag('li')
    this.attribute({ role: 'treeitem', tabindex: '-1' })
  }

  static template () {
    return TreeItemRowComponent.render({
      ...NAME,
      values: { hasChildren: true, labelId: 'folder-papers-label' },
      actions: { choose: this.boundMethodToChildComponent('choose'), toggle: this.boundMethodToChildComponent('toggle') }
    })
  }

  choose () {
    reported.push('choose')
  }

  toggle () {
    reported.push('toggle')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const items = []
const mountItem = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  items.push({ application, container })
  register(application, Components)
  application.register(Item.identifier, Item)
  render(Item.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-ui--tree-item-row"]')
}
afterEach(() => {
  items.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
  delete window.HTMLSpanElement.prototype.scrollWidth
  delete window.HTMLSpanElement.prototype.clientWidth
})

describe('TreeItemRow', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('.render', () => {
    test('renders a div, not chosen by default, with the unchosen look', async () => {
      const { element } = await mount(TreeItemRowComponent, NAME)

      expect(element.localName).toBe('div')
      expect(element.dataset.selected).toBe('false')
      expect([...element.classList]).toEqual(expect.arrayContaining(UNSELECTED_LOOK))
      expect([...element.classList]).not.toEqual(expect.arrayContaining(['tw:bg-ink']))
    })

    test('chosen, writes data-selected and the chosen look', async () => {
      const { element } = await mount(TreeItemRowComponent, { ...NAME, selected: true })

      expect(element.dataset.selected).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(SELECTED_LOOK))
      expect([...element.classList]).not.toContain('tw:hover:bg-sunk')
      expect([...element.classList]).not.toContain('tw:text-ink')
    })

    test('indents by its level, through the --yo-tree-level variable', async () => {
      const { element } = await mount(TreeItemRowComponent, { ...NAME, values: { level: 3 } })

      expect(element.style.getPropertyValue('--yo-tree-level')).toBe('3')
      expect(element.classList).toContain('tw:pl-[calc(var(--yo-tree-level,1)*1.5rem_-_1rem)]')
    })

    test('deeper than eight levels, keeps the eighth indent', async () => {
      const { element } = await mount(TreeItemRowComponent, { ...NAME, values: { level: 11 } })

      expect(element.style.getPropertyValue('--yo-tree-level')).toBe('8')
    })

    test.each([
      ['closed', 'chevron-right', false],
      ['open', 'chevron-down', true]
    ])('with children, %s, draws the %s icon', async (_, chevron, expanded) => {
      const { element } = await mount(TreeItemRowComponent, { ...NAME, values: { hasChildren: true, expanded } })

      expect(chevronNameOf(element)).toBe(chevron)
    })

    test('without children, keeps an empty space where the chevron goes', async () => {
      const { element } = await mount(TreeItemRowComponent, NAME)

      expect(chevronNameOf(element)).toBeUndefined()
      expect(disclosureOf(element).firstElementChild.classList).toContain('tw:size-4')
    })

    test('shows the name in a label with the id it is given', async () => {
      const { element } = await mount(TreeItemRowComponent, { ...NAME, values: { labelId: 'folder-papers-label' } })

      expect(labelOf(element).id).toBe('folder-papers-label')
      expect(labelOf(element).textContent).toBe('Papers')
      expect(labelOf(element).classList).toContain('tw:truncate')
    })

    test('places the icon it is given between the chevron and the name', async () => {
      const { element } = await mount(TreeItemRowComponent, { slots: { default: 'Papers', icon: 'the icon' } })

      expect(element.textContent.replace(/\s+/g, '')).toBe('theiconPapers')
    })

    test('refuses a missing name', () => {
      const error = errorFrom(() => TreeItemRowComponent.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--tree-item-row')
    })
  })

  describe('#choose', () => {
    test('a click on the row reaches its item\'s method', async () => {
      const element = await mountItem()

      labelOf(element).click()

      expect(reported).toEqual(['choose'])
    })

    test('a click on the name\'s tooltip never reaches its item\'s method', async () => {
      const element = await mountItem()
      await measureName(element, { content: 200, room: 120 })

      element.querySelector('[role="tooltip"]').click()

      expect(reported).toEqual([])
    })
  })

  describe('#labelTargetConnected', () => {
    test('a name that fits has no tooltip', async () => {
      const element = await mountItem()
      await measureName(element, { content: 80, room: 120 })

      expect(tooltipOf(element)).toBeNull()
    })

    test('a cut name shows in full in a tooltip on the label, which keeps its id', async () => {
      const element = await mountItem()

      await measureName(element, { content: 200, room: 120 })

      expect(tooltipOf(element).contains(labelOf(element))).toBe(true)
      expect(element.querySelector('[role="tooltip"]').textContent).toBe('Papers')
      expect(labelOf(element).id).toBe('folder-papers-label')
      expect(labelOf(element).hasAttribute('aria-describedby')).toBe(false)
    })

    test('the tooltip goes once the name fits again', async () => {
      const element = await mountItem()
      await measureName(element, { content: 200, room: 120 })

      await measureName(element, { content: 200, room: 240 })

      expect(tooltipOf(element)).toBeNull()
      expect(labelOf(element).textContent).toBe('Papers')
    })
  })

  describe('#disconnect', () => {
    test('stops watching its name\'s room', async () => {
      const { element } = await mount(TreeItemRowComponent, NAME)
      const before = FakeResizeObserver.observers.size

      element.remove()
      await nextTick()

      expect(FakeResizeObserver.observers.size).toBe(before - 1)
    })
  })

  describe('#requestToggle', () => {
    test('a click on the chevron dispatches toggle only, never choose', async () => {
      const element = await mountItem()

      disclosureOf(element).querySelector('svg').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(reported).toEqual(['toggle'])
    })
  })
})
