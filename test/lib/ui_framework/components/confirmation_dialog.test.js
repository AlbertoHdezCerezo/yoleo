/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, render } from 'lit-html'
import { ConfirmationDialogComponent } from '../../../../src/lib/ui_framework/components/confirmation_dialog_component.js'
import { DialogComponent } from '../../../../src/lib/ui_framework/components/dialog_component.js'
import { BaseComponent, StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { stubDialogMethods } from '../../../support/dialog.js'
import * as Components from '../../../../src/app/components/index.js'

const SLOTS = {
  heading: 'Remove 3 downloads from the list?',
  subtitle: 'The documents stay on your reMarkable; only YoLeo’s record of these downloads goes.',
  default: 'This can’t be undone.',
  cancelButton: 'Keep them',
  confirmButton: 'Remove 3'
}
const REQUIRED = { heading: SLOTS.heading, cancelButton: SLOTS.cancelButton, confirmButton: SLOTS.confirmButton }

// Dialog's base classes and its small width (dialog.test.js).
const DIALOG_CLASSES = ['tw:open:flex', 'tw:flex-col', 'tw:m-auto', 'tw:p-0', 'tw:bg-surface', 'tw:border', 'tw:border-edge',
  'tw:shadow-hard', 'tw:backdrop:bg-backdrop', 'tw:w-[400px]']

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const dialogOf = element => element.querySelector('dialog')
const buttonsOf = element => [...dialogOf(element).querySelectorAll('[data-component="ui--button"]')]

beforeAll(stubDialogMethods)

// A view that asks before removing, as Dp13 will: a trigger opens the confirmation, and its methods record
// each answer in order, with whether the dialog was still open and where focus was when it ran.
/** @type {{ name: string, dialogOpen: boolean, focused: Element | null }[]} */
let calls = []
class Removing extends BaseComponent {
  static {
    this.identifier = 'yo-test--removing'
    this.value('asking', StimulusValueTypes.Boolean)
  }

  static template () {
    return html`
      <button type="button" class="trigger">Remove…</button>
      ${ConfirmationDialogComponent.render({
        values: { open: this.asking },
        slots: SLOTS,
        actions: {
          confirm: this.boundMethodToChildComponent('remove'),
          cancel: this.boundMethodToChildComponent('keep'),
          close: this.boundMethodToChildComponent('stopAsking')
        }
      })}`
  }

  remove () { this.#record('remove') }
  keep () { this.#record('keep') }

  stopAsking () {
    this.#record('stopAsking')
    this.askingValue = false
  }

  #record (name) {
    calls.push({ name, dialogOpen: this.element.querySelector('dialog').open, focused: document.activeElement })
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountRemoving = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Removing.identifier, Removing)
  render(Removing.render(), container)
  await application.start()
  const view = container.firstElementChild
  const confirmation = view.querySelector('[data-component="ui--confirmation-dialog"]')
  return {
    view: application.getControllerForElementAndIdentifier(view, Removing.identifier),
    trigger: view.querySelector('.trigger'),
    dialog: dialogOf(confirmation),
    buttons: buttonsOf(confirmation)
  }
}

// Opens the confirmation from its trigger, as a user would.
const openFrom = async ({ view, trigger }) => {
  trigger.focus()
  view.askingValue = true
  await nextTick()
}

afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  calls = []
})

describe('ConfirmationDialog', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('takes no space of its own and renders a small, closed <dialog role="alertdialog"> with DialogComponent\'s classes', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: SLOTS })
      const dialog = dialogOf(element)

      expect(element.classList.contains('tw:contents')).toBe(true)
      expect(element.children).toHaveLength(1)
      expect(dialog.dataset.component).toBe('ui--dialog')
      expect(dialog.getAttribute('role')).toBe('alertdialog')
      expect(dialog.getAttribute('aria-modal')).toBe('true')
      expect(dialog.dataset.size).toBe('small')
      expect([...dialog.classList]).toEqual(expect.arrayContaining(DIALOG_CLASSES))
      expect(dialog.open).toBe(false)
    })

    test('shows the question as its heading, which names it, the subtitle and the body text', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: SLOTS })
      const dialog = dialogOf(element)
      const heading = dialog.querySelector('h2')

      expect(heading.textContent).toBe(SLOTS.heading)
      expect(dialog.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(dialog.querySelector('p').textContent).toBe(SLOTS.subtitle)
      expect(document.getElementById(`${dialog.id}-body`).textContent).toBe(SLOTS.default)
    })

    test('has two buttons in this order: the safe one in the default variant, then the danger one', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: SLOTS })
      const buttons = buttonsOf(element)

      expect(buttons.map(button => button.textContent.trim())).toEqual([SLOTS.cancelButton, SLOTS.confirmButton])
      expect(buttons.map(button => button.dataset.variant)).toEqual(['default', 'danger'])
    })

    test('has no close button', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: SLOTS })

      expect(element.querySelector('[data-component="ui--icon-button"]')).toBeNull()
    })

    test('is described by the subtitle and the body', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: SLOTS })
      const dialog = dialogOf(element)
      const descriptions = dialog.getAttribute('aria-describedby').split(' ').map(id => document.getElementById(id).textContent)

      expect(descriptions).toEqual([SLOTS.subtitle, SLOTS.default])
    })

    test.each([
      ['only the subtitle', { ...REQUIRED, subtitle: SLOTS.subtitle }, [SLOTS.subtitle]],
      ['only the body', { ...REQUIRED, default: SLOTS.default }, [SLOTS.default]]
    ])('with %s, it is described by that one', async (_, slots, expected) => {
      const { element } = await mount(ConfirmationDialogComponent, { slots })
      const ids = dialogOf(element).getAttribute('aria-describedby').split(' ')

      expect(ids.map(id => document.getElementById(id).textContent)).toEqual(expected)
    })

    test('with neither a subtitle nor a body, nothing describes it', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { slots: REQUIRED })

      expect(dialogOf(element).hasAttribute('aria-describedby')).toBe(false)
    })

    test('open: true opens its dialog and focuses the safe button, never the danger one', async () => {
      const { element } = await mount(ConfirmationDialogComponent, { values: { open: true }, slots: SLOTS })

      expect(dialogOf(element).open).toBe(true)
      expect(document.activeElement).toBe(buttonsOf(element)[0])
    })

    test.each(['heading', 'cancelButton', 'confirmButton'])('raises an ArgumentError naming the component without %s', (slot) => {
      const slots = Object.fromEntries(Object.entries(SLOTS).filter(([name]) => name !== slot))
      const error = errorFrom(() => ConfirmationDialogComponent.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--confirmation-dialog')
    })
  })

  describe('#requestConfirm', () => {
    test('the danger button closes the dialog, gives focus back, then runs the caller\'s confirm once and close', async () => {
      const removing = await mountRemoving()
      await openFrom(removing)

      removing.buttons[1].click()
      await nextTick()

      expect(removing.dialog.open).toBe(false)
      expect(calls.map(({ name }) => name)).toEqual(['remove', 'stopAsking'])
      expect(calls.every(({ dialogOpen, focused }) => !dialogOpen && focused === removing.trigger)).toBe(true)
      expect(removing.view.askingValue).toBe(false)
    })
  })

  describe('#requestCancel', () => {
    test('the safe button closes the dialog, then runs the caller\'s cancel once and close, not confirm', async () => {
      const removing = await mountRemoving()
      await openFrom(removing)

      removing.buttons[0].click()
      await nextTick()

      expect(removing.dialog.open).toBe(false)
      expect(calls.map(({ name }) => name)).toEqual(['keep', 'stopAsking'])
      expect(calls.every(({ dialogOpen, focused }) => !dialogOpen && focused === removing.trigger)).toBe(true)
    })
  })

  describe('#closed', () => {
    test('Escape closes it and runs the caller\'s cancel once and close, not confirm', async () => {
      const removing = await mountRemoving()
      await openFrom(removing)

      removing.dialog.dispatchEvent(new Event('cancel'))
      removing.dialog.close()
      await nextTick()

      expect(calls.map(({ name }) => name)).toEqual(['keep', 'stopAsking'])
    })

    test('each opening gives one answer: a confirm does not carry over to the next opening', async () => {
      const removing = await mountRemoving()
      await openFrom(removing)
      removing.buttons[1].click()
      await nextTick()

      await openFrom(removing)
      expect(removing.dialog.open).toBe(true)
      removing.buttons[0].click()
      await nextTick()

      expect(calls.map(({ name }) => name)).toEqual(['remove', 'stopAsking', 'keep', 'stopAsking'])
    })

    test('a click on the backdrop leaves it open and answers nothing', async () => {
      const removing = await mountRemoving()
      await openFrom(removing)

      // A click on the backdrop reaches the <dialog> element itself.
      removing.dialog.click()
      await nextTick()

      expect(removing.dialog.open).toBe(true)
      expect(removing.view.application.getControllerForElementAndIdentifier(removing.dialog, DialogComponent.identifier).openValue).toBe(true)
      expect(calls).toEqual([])
    })
  })
})
