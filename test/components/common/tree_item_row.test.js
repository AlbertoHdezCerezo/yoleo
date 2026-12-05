/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import TreeItemRow from '../../../src/components/common/tree_item_row_controller.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const NAME = { slots: { default: 'Papers' } }
const UNSELECTED_LOOK = ['tw:text-ink', 'tw:hover:bg-sunk', 'tw:[li:focus-visible>&]:outline-edge']
const SELECTED_LOOK = ['tw:bg-ink', 'tw:text-on-ink', 'tw:font-semibold', 'tw:[li:focus-visible>&]:outline-on-ink']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const disclosureOf = element => element.firstElementChild
const chevronNameOf = element => disclosureOf(element).querySelector('svg')?.getAttribute('data-yo-common--icon-name-value')
const labelOf = element => element.lastElementChild

// The row's item, as TreeItem is: it records what the row reports.
const reported = []
class Item extends BaseComponent {
  static {
    this.identifier = 'yo-test--item'
  }

  static template () {
    return TreeItemRow.render({
      ...NAME,
      values: { hasChildren: true },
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
  return container.querySelector('[data-controller="yo-common--tree-item-row"]')
}
afterEach(() => {
  items.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
})

describe('TreeItemRow', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a div, not chosen by default, with the unchosen look', async () => {
      const { element } = await mount(TreeItemRow, NAME)

      expect(element.localName).toBe('div')
      expect(element.dataset.selected).toBe('false')
      expect([...element.classList]).toEqual(expect.arrayContaining(UNSELECTED_LOOK))
      expect([...element.classList]).not.toEqual(expect.arrayContaining(['tw:bg-ink']))
    })

    test('chosen, writes data-selected and the chosen look', async () => {
      const { element } = await mount(TreeItemRow, { ...NAME, selected: true })

      expect(element.dataset.selected).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(SELECTED_LOOK))
      expect([...element.classList]).not.toContain('tw:hover:bg-sunk')
      expect([...element.classList]).not.toContain('tw:text-ink')
    })

    test('indents by its level, through the --yo-tree-level variable', async () => {
      const { element } = await mount(TreeItemRow, { ...NAME, values: { level: 3 } })

      expect(element.style.getPropertyValue('--yo-tree-level')).toBe('3')
      expect(element.classList).toContain('tw:pl-[calc(var(--yo-tree-level,1)*1.5rem_-_1rem)]')
    })

    test('deeper than eight levels, keeps the eighth indent', async () => {
      const { element } = await mount(TreeItemRow, { ...NAME, values: { level: 11 } })

      expect(element.style.getPropertyValue('--yo-tree-level')).toBe('8')
    })

    test.each([
      ['closed', 'chevron-right', false],
      ['open', 'chevron-down', true]
    ])('with children, %s, draws the %s icon', async (_, chevron, expanded) => {
      const { element } = await mount(TreeItemRow, { ...NAME, values: { hasChildren: true, expanded } })

      expect(chevronNameOf(element)).toBe(chevron)
    })

    test('without children, keeps an empty space where the chevron goes', async () => {
      const { element } = await mount(TreeItemRow, NAME)

      expect(chevronNameOf(element)).toBeUndefined()
      expect(disclosureOf(element).firstElementChild.classList).toContain('tw:size-4')
    })

    test('shows the name in a label with the id it is given', async () => {
      const { element } = await mount(TreeItemRow, { ...NAME, values: { labelId: 'folder-papers-label' } })

      expect(labelOf(element).id).toBe('folder-papers-label')
      expect(labelOf(element).textContent).toBe('Papers')
      expect(labelOf(element).classList).toContain('tw:truncate')
    })

    test('places the icon it is given between the chevron and the name', async () => {
      const { element } = await mount(TreeItemRow, { slots: { default: 'Papers', icon: 'the icon' } })

      expect(element.textContent.replace(/\s+/g, '')).toBe('theiconPapers')
    })

    test('refuses a missing name', () => {
      const error = errorFrom(() => TreeItemRow.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--tree-item-row')
    })
  })

  describe('#choose', () => {
    test('a click on the row reaches its item\'s method', async () => {
      const element = await mountItem()

      labelOf(element).click()

      expect(reported).toEqual(['choose'])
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
