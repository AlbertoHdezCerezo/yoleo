/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, render } from 'lit-html'
import { DialogComponent } from '../../../../src/lib/ui_framework/components/dialog_component.js'
import { BaseComponent, StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { stubDialogMethods } from '../../../support/dialog.js'
import * as Components from '../../../../src/app/components/index.js'

// It and its backdrop take the edges of the anchor --yo-dialog-container, a surface's frame, and centre on it.
const BASE = ['tw:open:flex', 'tw:flex-col', 'tw:m-auto', 'tw:p-0',
  'tw:[position-anchor:--yo-dialog-container]', 'tw:top-[anchor(top,0)]', 'tw:right-[anchor(right,0)]',
  'tw:bottom-[anchor(bottom,0)]', 'tw:left-[anchor(left,0)]',
  'tw:max-w-[calc(anchor-size(width,100vw)_-_32px)]', 'tw:max-h-[calc(anchor-size(height,100vh)_-_32px)]',
  'tw:bg-surface', 'tw:text-ink', 'tw:border', 'tw:border-edge', 'tw:shadow-hard',
  'tw:backdrop:[position-anchor:--yo-dialog-container]', 'tw:backdrop:top-[anchor(top,0)]',
  'tw:backdrop:right-[anchor(right,0)]', 'tw:backdrop:bottom-[anchor(bottom,0)]', 'tw:backdrop:left-[anchor(left,0)]',
  'tw:backdrop:bg-backdrop']
const WIDTHS = { small: 'tw:w-[400px]', medium: 'tw:w-[560px]', large: 'tw:w-[800px]' }

const CANCEL = { slots: { default: 'Cancel' } }
const RENAME = { variant: 'primary', slots: { default: 'Rename' } }
const RENAMING = { slots: { heading: 'Rename document', buttons: [CANCEL, RENAME] } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const headingOf = element => element.querySelector('h2')
const footerOf = element => element.lastElementChild
const closeButtonOf = element => element.querySelector('[data-component="ui--icon-button"]')

beforeAll(stubDialogMethods)

// A view with a Rename dialog of its own, as Op11 will be: a trigger opens it, and its close method sets the
// view's value back and counts the calls.
let closings = 0
class Renaming extends BaseComponent {
  static {
    this.identifier = 'yo-test--renaming'
    this.value('renaming', StimulusValueTypes.Boolean)
  }

  static template () {
    return html`
      <button type="button" class="trigger">Rename</button>
      ${DialogComponent.render({ ...RENAMING, values: { open: this.renaming }, actions: { close: this.boundMethodToChildComponent('stopRenaming') } })}`
  }

  stopRenaming () {
    closings += 1
    this.renamingValue = false
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountRenaming = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Renaming.identifier, Renaming)
  render(Renaming.render(), container)
  await application.start()
  const view = container.firstElementChild
  return { view: application.getControllerForElementAndIdentifier(view, Renaming.identifier), trigger: view.querySelector('.trigger'), dialog: view.querySelector('dialog') }
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  closings = 0
})

describe('Dialog', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a closed modal <dialog> with the base and medium classes, named by its h2 heading', async () => {
      const { element } = await mount(DialogComponent, RENAMING)
      const heading = headingOf(element)

      expect(element.localName).toBe('dialog')
      expect(element.open).toBe(false)
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE, WIDTHS.medium]))
      expect(element.dataset.size).toBe('medium')
      expect(element.getAttribute('aria-modal')).toBe('true')
      expect(heading.dataset.component).toBe('ui--heading')
      expect(heading.dataset.size).toBe('small')
      expect(heading.textContent).toBe('Rename document')
      expect(element.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(heading.id).toBe(`${element.id}-heading`)
    })

    test('a closed dialog has no flex class that would show it: only the open one is flex', async () => {
      const { element } = await mount(DialogComponent, RENAMING)

      expect(element.classList.contains('tw:flex')).toBe(false)
    })

    test('the backdrop behind it is the theme\'s backdrop token', async () => {
      const { element } = await mount(DialogComponent, RENAMING)

      expect(element.classList.contains('tw:backdrop:bg-backdrop')).toBe(true)
    })

    test.each(Object.entries(WIDTHS))('size %s writes its data-size and its width', async (size, width) => {
      const { element } = await mount(DialogComponent, { ...RENAMING, size })

      expect(element.dataset.size).toBe(size)
      expect(element.classList.contains(width)).toBe(true)
      Object.values(WIDTHS).filter(other => other !== width).forEach(other => expect(element.classList.contains(other)).toBe(false))
    })

    test('the subtitle is a small muted paragraph under the heading, which describes the dialog', async () => {
      const { element } = await mount(DialogComponent, { slots: { ...RENAMING.slots, subtitle: 'The name changes on your reMarkable too.' } })
      const subtitle = element.querySelector('p')

      expect(subtitle.dataset.component).toBe('ui--text')
      expect(subtitle.dataset.size).toBe('small')
      expect(subtitle.dataset.tone).toBe('muted')
      expect(subtitle.textContent).toBe('The name changes on your reMarkable too.')
      expect(subtitle.previousElementSibling).toBe(headingOf(element))
      expect(element.getAttribute('aria-describedby')).toBe(subtitle.id)
    })

    test('without a subtitle, nothing describes it', async () => {
      const { element } = await mount(DialogComponent, RENAMING)

      expect(element.querySelector('p')).toBeNull()
      expect(element.hasAttribute('aria-describedby')).toBe(false)
    })

    test('the default slot is the body, between the header and the footer', async () => {
      const { element } = await mount(DialogComponent, { slots: { ...RENAMING.slots, default: html`<input class="name">` } })

      expect(element.children).toHaveLength(3)
      expect(element.children[1].querySelector('input.name')).not.toBeNull()
      expect(element.children[1].id).toBe(`${element.id}-body`)
    })

    test('without the default slot, no body is drawn', async () => {
      const { element } = await mount(DialogComponent, RENAMING)

      expect(element.children).toHaveLength(2)
    })

    test('the footer holds the buttons in the order given', async () => {
      const { element } = await mount(DialogComponent, RENAMING)
      const buttons = [...footerOf(element).children]

      expect(buttons.map(button => button.dataset.component)).toEqual(['ui--button', 'ui--button'])
      expect(buttons.map(button => button.textContent.trim())).toEqual(['Cancel', 'Rename'])
      expect(buttons[1].dataset.variant).toBe('primary')
    })

    test('closeLabel shows an invisible small IconButton with the x icon, named by that label', async () => {
      const { element } = await mount(DialogComponent, { ...RENAMING, values: { closeLabel: 'Close' } })
      const close = closeButtonOf(element)

      expect(close.dataset.variant).toBe('invisible')
      expect(close.dataset.size).toBe('small')
      expect(close.querySelector('[data-controller="yo-ui--icon"]').getAttribute('data-yo-ui--icon-name-value')).toBe('x')
      expect(document.getElementById(close.getAttribute('aria-labelledby')).textContent.trim()).toBe('Close')
    })

    test('without closeLabel, there is no close button', async () => {
      const { element } = await mount(DialogComponent, RENAMING)

      expect(closeButtonOf(element)).toBeNull()
    })

    test.each([
      ['the heading is missing', { slots: { buttons: [CANCEL] } }],
      ['the buttons are missing', { slots: { heading: 'Rename document' } }],
      ['there are more than three buttons', { slots: { heading: 'Rename document', buttons: [CANCEL, CANCEL, CANCEL, RENAME] } }]
    ])('raises an ArgumentError naming the component when %s', (_, args) => {
      const error = errorFrom(() => DialogComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--dialog')
    })
  })

  describe('#openValueChanged', () => {
    test('open: true opens it as a modal and focuses the element marked autofocus', async () => {
      const { element } = await mount(DialogComponent, {
        values: { open: true },
        slots: { heading: 'Remove 3 downloads?', default: html`<input class="first"><input class="chosen" autofocus>`, buttons: [CANCEL] }
      })

      expect(element.open).toBe(true)
      expect(document.activeElement).toBe(element.querySelector('.chosen'))
    })

    test('without autofocus, it focuses the first focusable element in the body, not the close button', async () => {
      const { element } = await mount(DialogComponent, {
        values: { open: true, closeLabel: 'Close' },
        slots: { ...RENAMING.slots, default: html`<p>Pick a name.</p><input class="name">` }
      })

      expect(document.activeElement).toBe(element.querySelector('.name'))
    })

    test('a hidden input in the body is not where focus starts', async () => {
      const { element } = await mount(DialogComponent, {
        values: { open: true },
        slots: { ...RENAMING.slots, default: html`<input type="hidden" name="id" value="1"><input class="name">` }
      })

      expect(document.activeElement).toBe(element.querySelector('.name'))
    })

    test('with nothing focusable in the body, it focuses the first footer button, the safe one', async () => {
      const { element } = await mount(DialogComponent, { ...RENAMING, values: { open: true }, slots: { ...RENAMING.slots, default: 'Nothing to fill in.' } })

      expect(document.activeElement).toBe(footerOf(element).firstElementChild)
    })

    test('open: false closes it', async () => {
      const { element, component } = await mount(DialogComponent, { ...RENAMING, values: { open: true } })

      component.openValue = false
      await nextTick()

      expect(element.open).toBe(false)
    })
  })

  describe('#close', () => {
    test('Escape closes it, sets the caller\'s value back to false and runs the caller\'s close action once', async () => {
      const { view, dialog } = await mountRenaming()
      view.renamingValue = true
      await nextTick()

      dialog.dispatchEvent(new Event('cancel'))
      dialog.close()
      await nextTick()

      expect(dialog.open).toBe(false)
      expect(view.application.getControllerForElementAndIdentifier(dialog, DialogComponent.identifier).openValue).toBe(false)
      expect(view.renamingValue).toBe(false)
      expect(closings).toBe(1)
    })

    test('the caller can open it again after it closed', async () => {
      const { view, dialog } = await mountRenaming()
      view.renamingValue = true
      await nextTick()
      dialog.close()
      await nextTick()

      view.renamingValue = true
      await nextTick()

      expect(dialog.open).toBe(true)
    })

    test('gives focus back to the element that had it before the dialog opened', async () => {
      const { view, trigger, dialog } = await mountRenaming()
      trigger.focus()
      view.renamingValue = true
      await nextTick()
      expect(document.activeElement).not.toBe(trigger)

      dialog.close()
      await nextTick()

      expect(document.activeElement).toBe(trigger)
    })

    test('open: false from the caller runs the close action too', async () => {
      const { view, dialog } = await mountRenaming()
      view.renamingValue = true
      await nextTick()

      view.renamingValue = false
      await nextTick()

      expect(dialog.open).toBe(false)
      expect(closings).toBe(1)
    })
  })

  describe('#dismiss', () => {
    test('pressing the close button closes the dialog', async () => {
      const { element } = await mount(DialogComponent, { ...RENAMING, values: { open: true, closeLabel: 'Close' } })

      closeButtonOf(element).click()
      await nextTick()

      expect(element.open).toBe(false)
    })
  })
})
