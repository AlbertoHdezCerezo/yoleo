/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { PickerFolder } from '../../../../src/lib/ui_framework/components/folder_picker_component.js'
import { WidgetCardComponent } from '../../../../src/app/components/new_download/widget_card_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { isPopoverOpen, restorePopoverMethods, stubPopoverMethods } from '../../../support/popover.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const LABEL = 'YoLeo'
const TITLE = 'Send to reMarkable'
const MENU_LABEL = 'More'
const CLOSE_LABEL = 'Close'
const VALUES = { label: LABEL, title: TITLE, menuLabel: MENU_LABEL, closeLabel: CLOSE_LABEL }
const MENU = {
  slots: {
    groups: [
      { slots: { items: [{ slots: { default: 'Hide marks on this site' } }, { slots: { default: 'Hide marks everywhere' } }] } },
      { slots: { items: [{ slots: { default: 'Open YoLeo' } }] } }
    ]
  }
}
const DOCUMENT_TITLE = 'Attention Is All You Need'
const FORM = {
  phase: 'ready',
  surface: 'manager',
  slots: {
    preview: { values: { title: DOCUMENT_TITLE, facts: ['PDF', '2.2 MB'], site: 'arxiv.org', readingLabel: 'Reading the document…' } },
    name: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: DOCUMENT_TITLE } } } },
    folder: {
      layout: 'horizontal',
      labelWidth: 'narrow',
      slots: {
        label: 'Folder',
        folderPicker: {
          values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
          props: { folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [] })] },
          slots: { hint: 'Only folders are listed, never your documents.' }
        }
      }
    },
    submit: { slots: { default: 'Download to reMarkable' } }
  }
}
const CHECKS = {
  values: { label: 'Things to check' },
  slots: { checks: [{ tone: 'danger', slots: { title: 'Couldn’t read the document', default: 'arxiv.org answered “not found” (404).' } }] }
}
const RETRY = { variant: 'primary', slots: { default: 'Try again' } }
const EMPTY_STATE = {
  size: 'spacious',
  slots: { visual: { values: { name: 'download' } }, heading: 'Set up YoLeo first', primaryAction: 'Set up YoLeo' }
}

const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const card = (slots = {}) => ({ values: VALUES, slots: { menu: MENU, ...slots } })
const componentOf = (element, name) => element.querySelector(`[data-component$="--${name}"]`)
const closeButtonOf = element => element.querySelector(`#${element.id}-close`)
const menuTriggerOf = element => element.querySelector(`#${element.id}-menu-trigger`)
const textOfIds = ids => ids.split(' ').map(id => document.getElementById(id).textContent.trim())
const press = (target, key) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

// The link widget's view, as it will place the card: it closes the card when the card asks.
const closed = []
class LinkWidgetView extends BaseComponent {
  static {
    this.identifier = 'yo-test--link-widget-view'
  }

  static template () {
    return html`${WidgetCardComponent.render({ ...card({ form: FORM }), actions: { close: this.boundMethodToChildComponent('closeCard') } })}`
  }

  closeCard () {
    closed.push('card')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountView = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(LinkWidgetView.identifier, LinkWidgetView)
  render(LinkWidgetView.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-new-download--widget-card"]')
}

describe('WidgetCard', () => {
  beforeAll(() => {
    // the folder picker's tree rows measure their labels
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })
  beforeEach(stubPopoverMethods)
  afterEach(() => {
    // a focused trigger keeps its label tooltip open, listening for Escape on the document
    document.activeElement?.blur()
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
    closed.length = 0
    restorePopoverMethods()
  })

  describe('constructor', () => {
    test.each([
      ['no body', {}],
      ['a form and checks', { form: FORM, checks: CHECKS }],
      ['checks and an empty state', { checks: CHECKS, emptyState: EMPTY_STATE }],
      ['all three bodies', { form: FORM, checks: CHECKS, emptyState: EMPTY_STATE }]
    ])('with %s raises an ArgumentError (mustHaveExactlyOneBody)', (_, slots) => {
      const error = errorFrom(() => WidgetCardComponent.render(card(slots)))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-new-download--widget-card')
    })

    test('with retry but no checks raises an ArgumentError (retryNeedsChecks)', () => {
      expect(() => WidgetCardComponent.render(card({ emptyState: EMPTY_STATE, retry: RETRY }))).toThrow(ArgumentError)
    })

    test.each([
      ['label', { ...VALUES, label: '' }],
      ['title', { ...VALUES, title: '' }]
    ])('with an empty %s raises an ArgumentError', (_, values) => {
      expect(() => WidgetCardComponent.render({ values, slots: { menu: MENU, form: FORM } })).toThrow(ArgumentError)
    })

    test.each([
      ['menuLabel', { ...VALUES, menuLabel: '' }],
      ['closeLabel', { ...VALUES, closeLabel: '' }]
    ])('with an empty %s raises an ArgumentError, from its IconButton', (_, values) => {
      const error = errorFrom(() => WidgetCardComponent.render({ values, slots: { menu: MENU, form: FORM } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--icon-button')
    })

    test('without a menu raises an ArgumentError', () => {
      expect(() => WidgetCardComponent.render({ values: VALUES, slots: { form: FORM } })).toThrow(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders a dialog named by its label and title, with More and Close buttons named by their labels', async () => {
      const { element } = await mount(WidgetCardComponent, card({ form: FORM }))
      const trigger = menuTriggerOf(element)
      const close = closeButtonOf(element)

      expect(element.getAttribute('role')).toBe('dialog')
      expect(element.hasAttribute('aria-modal')).toBe(false)
      expect(textOfIds(element.getAttribute('aria-labelledby'))).toEqual([LABEL, TITLE])
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
      expect(trigger.dataset.variant).toBe('invisible')
      expect(trigger.dataset.size).toBe('small')
      expect(textOfIds(trigger.getAttribute('aria-labelledby'))).toEqual([MENU_LABEL])
      expect(close.dataset.variant).toBe('invisible')
      expect(close.dataset.size).toBe('small')
      expect(textOfIds(close.getAttribute('aria-labelledby'))).toEqual([CLOSE_LABEL])
    })

    test('lines the menu\'s list up at the end of its trigger', async () => {
      const { element } = await mount(WidgetCardComponent, card({ form: FORM }))

      expect(componentOf(element, 'menu').getAttribute('data-yo-ui--menu-align-value')).toBe('end')
    })

    test('form renders a DownloadForm in the widget surface, whatever surface the caller passes', async () => {
      const { element } = await mount(WidgetCardComponent, card({ form: FORM }))
      const form = componentOf(element, 'download-form')

      expect(form.tagName).toBe('FORM')
      expect(form.dataset.surface).toBe('widget')
      expect(componentOf(element, 'download-checks')).toBeNull()
      expect(componentOf(element, 'blankslate')).toBeNull()
    })

    test('checks renders the DownloadChecks, and retry under it as a block default Button', async () => {
      const { element } = await mount(WidgetCardComponent, card({ checks: CHECKS, retry: RETRY }))
      const checks = componentOf(element, 'download-checks')
      const retry = [...element.querySelectorAll('[data-component="ui--button"]')].at(-1)

      expect(checks).not.toBeNull()
      expect(checks.compareDocumentPosition(retry) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(retry.dataset.variant).toBe('default')
      expect(retry.dataset.block).toBe('true')
      expect(componentOf(element, 'download-form')).toBeNull()
    })

    test('checks render without a retry button when none is given', async () => {
      const { element } = await mount(WidgetCardComponent, card({ checks: CHECKS }))

      expect(componentOf(element, 'download-checks')).not.toBeNull()
      expect(element.querySelector('[data-component="ui--button"]')).toBeNull()
    })

    test('emptyState renders a narrow Blankslate, whatever size the caller passes', async () => {
      const { element } = await mount(WidgetCardComponent, card({ emptyState: EMPTY_STATE }))
      const blankslate = componentOf(element, 'blankslate')

      expect(blankslate.dataset.size).toBe('narrow')
      expect(componentOf(element, 'download-form')).toBeNull()
    })
  })

  describe('#requestClose', () => {
    test('pressing Close dispatches close and runs the caller\'s method', async () => {
      const element = await mountView()
      const dispatched = []
      element.addEventListener('yo-new-download--widget-card:close', event => dispatched.push(event.type))
      closeButtonOf(element).click()

      expect(dispatched).toEqual(['yo-new-download--widget-card:close'])
      expect(closed).toEqual(['card'])
    })
  })

  describe('#dismiss', () => {
    test('Escape inside the card asks to close it', async () => {
      const element = await mountView()
      press(element.querySelector('input'), 'Escape')

      expect(closed).toEqual(['card'])
    })

    test('Escape on the card itself asks to close it', async () => {
      const element = await mountView()
      press(element, 'Escape')

      expect(closed).toEqual(['card'])
    })

    test('other keys leave the card open', async () => {
      const element = await mountView()
      press(element.querySelector('input'), 'Enter')
      press(element, 'a')

      expect(closed).toEqual([])
    })

    test('Escape in its open menu closes only the menu', async () => {
      const element = await mountView()
      menuTriggerOf(element).click()
      await nextTick()
      const list = element.querySelector('[role="menu"]')
      const openedFirst = isPopoverOpen(list)
      press(list.querySelector('[role^="menuitem"]'), 'Escape')
      await nextTick()

      expect(openedFirst).toBe(true)
      expect(isPopoverOpen(list)).toBe(false)
      expect(closed).toEqual([])
    })
  })
})
