/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import Menu from '../../../src/components/common/menu_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const MORE_ACTIONS = { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: { values: { name: 'more' } } } }
const FILTER = { size: 'small', slots: { default: 'Filter' } }
const ACTIONS = { slots: { items: [{ slots: { default: 'Open in Documents' } }, { slots: { default: 'Open the link' } }] } }
const MORE = { slots: { items: [{ slots: { default: 'Send again' } }, { slots: { default: 'Rename' } }] } }

// Stimulus reports value changes from a MutationObserver; the browser fires toggle events in a task of their own.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

// jsdom has no popover API: the browser's part is stood in for. A popover toggles in a task of its own, as in the
// browser, and a click on a popovertarget that nothing cancelled toggles its popover.
const openPopovers = new Set()
const toggle = (popover, newState) => {
  if (newState === 'open') openPopovers.add(popover)
  else openPopovers.delete(popover)
  setTimeout(() => popover.dispatchEvent(Object.assign(new window.Event('toggle'), { newState })))
}
const invoke = (event) => {
  const invoker = event.target.closest('[popovertarget]')
  if (event.defaultPrevented || !invoker) return
  const popover = document.getElementById(invoker.getAttribute('popovertarget'))
  toggle(popover, openPopovers.has(popover) ? 'closed' : 'open')
}
const setWindowSize = (width, height) => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width })
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height })
}

// jsdom has no layout: an 800 × 600 window, with every box at its top-left corner unless a spec says otherwise.
beforeAll(() => {
  setWindowSize(800, 600)
  window.HTMLElement.prototype.showPopover = function () { if (!openPopovers.has(this)) toggle(this, 'open') }
  window.HTMLElement.prototype.hidePopover = function () { if (openPopovers.has(this)) toggle(this, 'closed') }
})
afterAll(() => {
  delete window.HTMLElement.prototype.showPopover
  delete window.HTMLElement.prototype.hidePopover
})
beforeEach(() => document.addEventListener('click', invoke))
afterEach(() => {
  document.removeEventListener('click', invoke)
  openPopovers.clear()
})

const triggerOf = element => element.querySelector(':scope > [popovertarget]')
const listOf = element => element.querySelector('[role="menu"]')
const itemsOf = element => [...listOf(element).querySelectorAll('[role^="menuitem"]')]
const labelsOf = element => itemsOf(element).map(item => document.getElementById(`${item.id}-label`).textContent)
const isOpen = element => openPopovers.has(listOf(element))
const press = (target, key, options = {}) =>
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }))

const open = async (element) => {
  triggerOf(element).click()
  await nextTick()
}

/** Mounts a menu and opens it from its trigger. */
const mountOpen = async (args) => {
  const mounted = await mount(Menu, args)
  await open(mounted.element)
  return mounted
}

// A list's header, as the downloads list will have: a filter menu whose choices it keeps, and a menu of actions.
const chosen = []
class Header extends BaseComponent {
  static {
    this.identifier = 'yo-test--header'
    this.value('failed', StimulusValueTypes.Boolean)
    this.value('running', StimulusValueTypes.Boolean)
    this.value('heading', StimulusValueTypes.String, { default: 'Downloads' })
  }

  static template () {
    const select = this.boundMethodToChildComponent('record')
    return html`
      <h2>${this.heading}</h2>
      ${Menu.render({
        id: 'filter',
        slots: {
          button: FILTER,
          groups: [{
            values: { selectionVariant: 'multiple' },
            slots: {
              title: 'State',
              items: [
                { values: { selected: this.failed }, data: { state: 'failed' }, slots: { default: 'Failed', trailingText: '1' }, actions: { select } },
                { values: { selected: this.running }, data: { state: 'running' }, slots: { default: 'In progress', trailingText: '4' }, actions: { select } }
              ]
            }
          }]
        }
      })}
      ${Menu.render({
        id: 'actions',
        slots: {
          iconButton: MORE_ACTIONS,
          groups: [{
            slots: {
              items: [
                { slots: { default: 'Send again' }, data: { state: 'send' }, actions: { select } },
                { inactive: true, data: { state: 'send-all' }, slots: { default: 'Send all', description: 'Select them first' }, actions: { select } }
              ]
            }
          }]
        }
      })}`
  }

  // what was chosen, whether its menu was still open, and where focus was
  record (event) {
    const { state } = event.currentTarget.dataset
    const menu = event.currentTarget.closest('[data-controller="yo-common--menu"]')
    chosen.push({ state, open: openPopovers.has(listOf(menu)), focus: document.activeElement })
    if (state === 'failed') this.failedValue = !this.failedValue
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const headers = []
const mountHeader = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  headers.push({ application, container })
  register(application, Components)
  application.register(Header.identifier, Header)
  render(Header.render(), container)
  await application.start()
  return {
    header: application.getControllerForElementAndIdentifier(container.firstElementChild, Header.identifier),
    filter: document.getElementById('filter'),
    actions: document.getElementById('actions')
  }
}
afterEach(() => {
  headers.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  chosen.length = 0
})

describe('Menu', () => {
  beforeAll(() => register(new Application(), Components))
  // Stopping a test's application doesn't disconnect its components: a trigger left focused keeps its label
  // tooltip open, listening for Escape on the document, until it loses focus. Blurred here, since this block's
  // hooks run before mount() removes what it mounted.
  afterEach(() => document.activeElement?.blur())

  describe('constructor', () => {
    test.each([
      ['neither a button nor an icon button', {}],
      ['both a button and an icon button', { button: FILTER, iconButton: MORE_ACTIONS }]
    ])('with %s raises an ArgumentError', (_, triggers) => {
      const error = errorFrom(() => Menu.render({ slots: { ...triggers, groups: [ACTIONS] } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--menu')
    })

    test('without groups raises an ArgumentError', () => {
      expect(() => Menu.render({ slots: { iconButton: MORE_ACTIONS, groups: [] } })).toThrow(ArgumentError)
    })

    test('refuses an unknown align', () => {
      expect(() => Menu.render({ values: { align: 'center' }, slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })).toThrow(ArgumentError)
    })
  })

  describe('.render', () => {
    test('an icon button trigger opens a menu popover named by the button\'s label tooltip', async () => {
      const { element } = await mount(Menu, { id: 'row-menu', slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      const trigger = triggerOf(element)
      const list = listOf(element)

      expect(element.classList).toContain('tw:contents')
      expect(trigger.id).toBe('row-menu-trigger')
      expect(trigger.getAttribute('data-controller')).toBe('yo-common--icon-button')
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
      expect(trigger.getAttribute('aria-expanded')).toBe('false')
      expect(trigger.getAttribute('aria-controls')).toBe('row-menu-list')
      expect(trigger.getAttribute('popovertarget')).toBe('row-menu-list')
      expect(list.id).toBe('row-menu-list')
      expect(list.getAttribute('popover')).toBe('auto')
      expect(list.getAttribute('aria-labelledby')).toBe('row-menu-trigger-tooltip-bubble')
      expect(document.getElementById(list.getAttribute('aria-labelledby')).textContent).toBe('More actions')
    })

    test('a button trigger gets its chevron and names the menu with its words, keeping the caller\'s options', async () => {
      const { element } = await mount(Menu, { slots: { button: { ...FILTER, values: { count: 1 } }, groups: [ACTIONS] } })
      const trigger = triggerOf(element)

      expect(trigger.getAttribute('data-controller')).toBe('yo-common--button')
      expect(trigger.dataset.trailingAction).toBe('true')
      expect(trigger.dataset.size).toBe('small')
      expect(trigger.getAttribute('data-yo-common--button-count-value')).toBe('1')
      expect(listOf(element).getAttribute('aria-labelledby')).toBe(trigger.id)
      expect(trigger.id).toBe(`${element.id}-trigger`)
    })

    test('draws a divider between two groups, never before the first', async () => {
      const { element } = await mount(Menu, { slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS, MORE, ACTIONS] } })
      const children = [...listOf(element).children]

      expect(children.map(child => child.localName)).toEqual(['div', 'hr', 'div', 'hr', 'div'])
    })

    test('the list declares resize and scroll actions on the window, scroll in the capture phase, running followAnchor()', async () => {
      const { element } = await mount(Menu, { slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      const actions = listOf(element).dataset.action.split(' ')

      expect(actions).toEqual(expect.arrayContaining([
        'resize@window->yo-common--menu#followAnchor',
        'scroll@window->yo-common--menu#followAnchor:capture:passive'
      ]))
    })
  })

  describe('#toggled', () => {
    test('a click on the trigger opens the menu on its first item and sets aria-expanded', async () => {
      const { element, component } = await mountOpen({ slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS, MORE] } })
      await nextTick()

      expect(isOpen(element)).toBe(true)
      expect(component.openValue).toBe(true)
      expect(triggerOf(element).getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(itemsOf(element)[0])
    })

    test('closing sets aria-expanded back to false', async () => {
      const { element } = await mountOpen({ slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      listOf(element).hidePopover()
      await nextTick()
      await nextTick()

      expect(triggerOf(element).getAttribute('aria-expanded')).toBe('false')
    })

    test('closed with focus lost on the page, gives focus back to the trigger', async () => {
      const { element } = await mountOpen({ slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      document.activeElement.blur()
      listOf(element).hidePopover()
      await nextTick()

      expect(document.activeElement).toBe(triggerOf(element))
    })

    test('an inactive trigger does not open', async () => {
      const { element } = await mount(Menu, { slots: { iconButton: { ...MORE_ACTIONS, inactive: true }, groups: [ACTIONS] } })
      await open(element)

      expect(isOpen(element)).toBe(false)
    })
  })

  describe('#navigate', () => {
    const fourItems = { slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS, MORE] } }

    test.each([
      ['ArrowDown', 'Open in Documents'],
      ['ArrowUp', 'Rename']
    ])('%s on the trigger opens the menu on the %s item', async (key, label) => {
      const { element } = await mount(Menu, fourItems)
      press(triggerOf(element), key)
      await nextTick()

      expect(isOpen(element)).toBe(true)
      expect(document.getElementById(`${document.activeElement.id}-label`).textContent).toBe(label)
    })

    test('Down and Up move through the items and wrap at the ends', async () => {
      const { element } = await mountOpen(fourItems)
      const items = itemsOf(element)

      press(items[0], 'ArrowUp')
      expect(document.activeElement).toBe(items[3])
      press(items[3], 'ArrowDown')
      expect(document.activeElement).toBe(items[0])
      press(items[0], 'ArrowDown')
      expect(document.activeElement).toBe(items[1])
    })

    test('Home and End go to the first and the last item', async () => {
      const { element } = await mountOpen(fourItems)
      const items = itemsOf(element)

      press(items[1], 'End')
      expect(document.activeElement).toBe(items[3])
      press(items[3], 'Home')
      expect(document.activeElement).toBe(items[0])
    })

    test('a letter goes to the next item whose label starts with it, and typing it again cycles', async () => {
      const { element } = await mountOpen(fourItems)
      const items = itemsOf(element)

      expect(labelsOf(element)).toEqual(['Open in Documents', 'Open the link', 'Send again', 'Rename'])
      press(items[0], 'o')
      expect(document.activeElement).toBe(items[1])
      press(items[1], 'O')
      expect(document.activeElement).toBe(items[0])
      press(items[0], 'r')
      expect(document.activeElement).toBe(items[3])
    })

    test('Escape closes the menu, gives focus back to the trigger, and goes no further', async () => {
      const { element } = await mountOpen(fourItems)
      const escapes = []
      const record = event => escapes.push(event.key)
      document.body.addEventListener('keydown', record)
      press(itemsOf(element)[1], 'Escape')
      document.body.removeEventListener('keydown', record)
      await nextTick()

      expect(isOpen(element)).toBe(false)
      expect(document.activeElement).toBe(triggerOf(element))
      expect(escapes).toEqual([])
    })

    test('Tab closes the menu and lets the browser move on from the trigger', async () => {
      const { element } = await mountOpen(fourItems)
      const tab = new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      itemsOf(element)[0].dispatchEvent(tab)
      await nextTick()

      expect(isOpen(element)).toBe(false)
      expect(tab.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(triggerOf(element))
    })

    // plain markup stands in for ListItem (#56): a row with a stretched title button, the menu in its trailing area
    test('a menu in a list row\'s trailing area opens from its trigger and closes with focus back on it', async () => {
      const container = document.createElement('div')
      document.body.append(container)
      const application = new Application(container)
      register(application, Components)
      render(html`
      <ul><li class="tw:relative">
        <button type="button" class="tw:absolute tw:inset-0">Attention is all you need</button>
        <span class="tw:relative">${Menu.render({ slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })}</span>
      </li></ul>`, container)
      await application.start()
      const element = container.querySelector('[data-controller="yo-common--menu"]')
      press(triggerOf(element), 'ArrowDown')
      await nextTick()
      const openedOnFirst = document.activeElement === itemsOf(element)[0]
      press(itemsOf(element)[0], 'Escape')
      await nextTick()

      expect(openedOnFirst).toBe(true)
      expect(isOpen(element)).toBe(false)
      expect(document.activeElement).toBe(triggerOf(element))
      application.stop()
      container.remove()
    })
  })

  describe('#close', () => {
    test('an action runs the caller\'s select after closing the menu, with focus back on the trigger', async () => {
      const { actions } = await mountHeader()
      await open(actions)
      itemsOf(actions)[0].click()

      expect(chosen).toEqual([{ state: 'send', open: false, focus: triggerOf(actions) }])
    })

    test('a multiple choice runs the caller\'s select and stays open; the new selection keeps it open', async () => {
      const { filter } = await mountHeader()
      await open(filter)
      itemsOf(filter)[0].click()
      await nextTick()

      expect(chosen).toEqual([{ state: 'failed', open: true, focus: itemsOf(filter)[0] }])
      expect(itemsOf(filter)[0].getAttribute('aria-checked')).toBe('true')
      expect(isOpen(filter)).toBe(true)
      expect(triggerOf(filter).getAttribute('aria-expanded')).toBe('true')
    })

    test('an inactive item runs nothing and stays open', async () => {
      const { actions } = await mountHeader()
      await open(actions)
      itemsOf(actions)[1].click()

      expect(chosen).toEqual([])
      expect(isOpen(actions)).toBe(true)
    })

    test('the parent rendering again for another reason leaves it open', async () => {
      const { header, actions } = await mountHeader()
      await open(actions)
      header.headingValue = 'All downloads'
      await nextTick()

      expect(isOpen(actions)).toBe(true)
      expect(triggerOf(actions).getAttribute('aria-expanded')).toBe('true')
    })
  })

  describe('#placeFloating', () => {
    test('while closed, leaves the list alone', async () => {
      const { element, component } = await mount(Menu, { slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      component.placeFloating()

      expect(listOf(element).hasAttribute('style')).toBe(false)
    })

    test.each([
      ['start', { left: 100 }],
      ['end', { left: 340 - 240 }]
    ])('open, places the list below its trigger, aligned to its %s', async (align, { left }) => {
      const { element } = await mount(Menu, { values: { align }, slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      triggerOf(element).getBoundingClientRect = () => ({ top: 50, bottom: 80, left: 100, right: 340, width: 240, height: 30 })
      listOf(element).getBoundingClientRect = () => ({ width: 240, height: 100 })
      await open(element)

      expect(listOf(element).style.top).toBe('84px')
      expect(listOf(element).style.left).toBe(`${left}px`)
    })

    test('opens above its trigger when there is no room below, and stays 8px inside the window', async () => {
      const { element } = await mount(Menu, { values: { align: 'end' }, slots: { button: FILTER, groups: [ACTIONS] } })
      triggerOf(element).getBoundingClientRect = () => ({ top: 540, bottom: 570, left: 10, right: 90, width: 80, height: 30 })
      listOf(element).getBoundingClientRect = () => ({ width: 240, height: 100 })
      await open(element)

      expect(listOf(element).style.top).toBe('436px')
      expect(listOf(element).style.left).toBe('8px')
    })
  })

  describe('#followAnchor', () => {
    test('closes once its trigger has left the window', async () => {
      const { element, component } = await mountOpen({ slots: { iconButton: MORE_ACTIONS, groups: [ACTIONS] } })
      triggerOf(element).getBoundingClientRect = () => ({ top: -40, bottom: -10, left: 100, right: 130, width: 30, height: 30 })
      itemsOf(element)[0].blur()
      component.followAnchor()
      await nextTick()

      expect(isOpen(element)).toBe(false)
      expect(document.activeElement).toBe(triggerOf(element))
    })
  })
})
