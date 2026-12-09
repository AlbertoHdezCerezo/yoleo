/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { jest } from '@jest/globals'
import { render } from 'lit-html'
import { ToastController } from '../../../src/components/common/toast_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const REGION = ['tw:group/toast', 'tw:absolute', 'tw:inset-x-0', 'tw:bottom-5', 'tw:z-10', 'tw:flex', 'tw:justify-center', 'tw:pointer-events-none']
const SAVED = 'Saved. New downloads from arxiv.org use it.'
const RENAME_FAILED = 'Couldn’t rename: the name is empty.'
const SHORT = 6000
const LONG = 10000

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

// Stimulus reports value changes from a MutationObserver: let it run.
const settle = () => jest.advanceTimersByTimeAsync(0)
const boxOf = element => element.querySelector('[data-yo-common--toast-target="box"]')
const iconOf = element => element.querySelector('[data-controller="yo-common--icon"]')
const dismissButtonOf = element => element.querySelector('[data-controller="yo-common--icon-button"]')
const hidesOf = (element) => {
  const hides = []
  element.addEventListener('yo-common--toast:hide', event => hides.push(event.detail))
  return hides
}
const show = async (component, message = SAVED) => {
  component.messageValue = message
  await settle()
}

// A view that says what happened, as the views will: it forgets the message when the toast leaves.
const cleared = []
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
    this.value('toastVariant', StimulusValueTypes.String, { default: 'default' })
    this.value('toastMessage', StimulusValueTypes.String)
  }

  static template () {
    return html`
      <button type="button">Rename</button>
      ${ToastController.render({
        variant: this.toastVariant,
        values: { message: this.toastMessage, dismissLabel: 'Dismiss' },
        actions: { hide: this.boundMethodToChildComponent('clearToast') }
      })}`
  }

  clearToast (event) {
    cleared.push(event.detail)
    this.toastMessageValue = ''
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountNotices = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notices.identifier, Notices)
  render(Notices.render(), container)
  await application.start()
  const element = container.firstElementChild
  return {
    notices: application.getControllerForElementAndIdentifier(element, Notices.identifier),
    toast: element.querySelector('[data-controller="yo-common--toast"]'),
    button: element.querySelector('button')
  }
}

// the dismiss button's tooltip opens a popover when the button gets focus
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  cleared.length = 0
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Toast', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('with no message, renders an empty status region across the bottom, and no box', async () => {
      const { element } = await mount(ToastController)

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('status')
      expect(element.dataset.variant).toBe('default')
      expect([...element.classList]).toEqual(expect.arrayContaining(REGION))
      expect(element.children).toHaveLength(0)
      expect(element.textContent.trim()).toBe('')
    })

    test.each([
      ['default', 'info'],
      ['success', 'check'],
      ['attention', 'alert'],
      ['danger', 'no-access']
    ])('%s: with a message, renders the box with the %s icon and the message', async (variant, icon) => {
      const { element } = await mount(ToastController, { variant, values: { message: SAVED, dismissLabel: 'Dismiss' } })

      expect(element.dataset.variant).toBe(variant)
      expect(boxOf(element)).not.toBeNull()
      expect(boxOf(element).classList).toContain('tw:pointer-events-auto')
      expect(iconOf(element).getAttribute('data-yo-common--icon-name-value')).toBe(icon)
      expect(boxOf(element).textContent).toContain(SAVED)
    })

    test('the icon carries its colour behind the toast\'s variant', async () => {
      const { element } = await mount(ToastController, { values: { message: SAVED } })

      expect([...iconOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:group-data-[variant=success]/toast:text-success',
        'tw:group-data-[variant=attention]/toast:text-attention',
        'tw:group-data-[variant=danger]/toast:text-danger'
      ]))
    })

    test('the box carries its edge and a wash of its colour behind the toast\'s variant, over the ink edge and the surface', async () => {
      const { element } = await mount(ToastController, { values: { message: SAVED } })

      expect([...boxOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:border-edge',
        'tw:bg-surface',
        'tw:bg-linear-to-r',
        'tw:group-data-[variant=success]/toast:border-success',
        'tw:group-data-[variant=success]/toast:from-success/8',
        'tw:group-data-[variant=success]/toast:to-success/8',
        'tw:group-data-[variant=attention]/toast:border-attention',
        'tw:group-data-[variant=attention]/toast:from-attention/8',
        'tw:group-data-[variant=attention]/toast:to-attention/8',
        'tw:group-data-[variant=danger]/toast:border-danger',
        'tw:group-data-[variant=danger]/toast:from-danger/8',
        'tw:group-data-[variant=danger]/toast:to-danger/8'
      ]))
    })

    test('a toast that leaves by itself has no dismiss button', async () => {
      const { element } = await mount(ToastController, { variant: 'success', values: { message: SAVED } })

      expect(dismissButtonOf(element)).toBeNull()
    })

    test.each([
      ['danger', { variant: 'danger', values: { message: RENAME_FAILED, dismissLabel: 'Dismiss' } }],
      ['duration none', { values: { message: SAVED, duration: 'none', dismissLabel: 'Dismiss' } }]
    ])('%s: shows the dismiss button, named by dismissLabel', async (_, args) => {
      const { element } = await mount(ToastController, args)
      const button = dismissButtonOf(element)

      expect(button).not.toBeNull()
      expect(document.getElementById(button.getAttribute('aria-labelledby')).textContent).toBe('Dismiss')
    })

    test.each([
      ['danger', { variant: 'danger' }],
      ['duration none', { values: { duration: 'none' } }]
    ])('%s without a dismissLabel raises an ArgumentError', (_, args) => {
      const error = errorFrom(() => ToastController.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--toast')
    })

    test('a duration outside its list raises an ArgumentError', () => {
      const error = errorFrom(() => ToastController.render({ values: { duration: 'forever' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--toast')
    })
  })

  describe('#messageValueChanged', () => {
    test.each([
      ['short', SHORT],
      ['long', LONG]
    ])('%s leaves after its time, firing hide with reason timeout', async (duration, ms) => {
      const { element, component } = await mount(ToastController, { values: { duration } })
      const hides = hidesOf(element)
      await show(component)

      await jest.advanceTimersByTimeAsync(ms - 1)
      expect(boxOf(element)).not.toBeNull()
      expect(hides).toEqual([])

      await jest.advanceTimersByTimeAsync(1)
      expect(hides).toEqual([{ reason: 'timeout', hadFocus: false }])
      expect(boxOf(element)).toBeNull()
    })

    test('a new message replaces the one showing and starts its time again', async () => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)
      await jest.advanceTimersByTimeAsync(SHORT - 1000)

      await show(component, 'Renamed on your reMarkable.')
      await jest.advanceTimersByTimeAsync(SHORT - 1)

      expect(boxOf(element).textContent).toContain('Renamed on your reMarkable.')
      expect(boxOf(element).textContent).not.toContain(SAVED)
      expect(hides).toEqual([])
      await jest.advanceTimersByTimeAsync(1)
      expect(hides).toHaveLength(1)
    })

    test.each([
      ['danger', { variant: 'danger', values: { dismissLabel: 'Dismiss' } }],
      ['duration none', { values: { duration: 'none', dismissLabel: 'Dismiss' } }]
    ])('%s never leaves by itself', async (_, args) => {
      const { element, component } = await mount(ToastController, args)
      const hides = hidesOf(element)
      await show(component, RENAME_FAILED)

      await jest.advanceTimersByTimeAsync(LONG * 10)

      expect(hides).toEqual([])
      expect(boxOf(element)).not.toBeNull()
    })

    test('the view forgets its message when the toast leaves, so the same message shows again', async () => {
      const { notices, toast } = await mountNotices()
      notices.toastMessageValue = SAVED
      await settle()

      await jest.advanceTimersByTimeAsync(SHORT)
      expect(cleared).toEqual([{ reason: 'timeout', hadFocus: false }])
      expect(boxOf(toast)).toBeNull()

      notices.toastMessageValue = SAVED
      await settle()
      expect(boxOf(toast).textContent).toContain(SAVED)
    })
  })

  describe('#variantValueChanged', () => {
    test('a toast showing that becomes danger stays, with its dismiss button', async () => {
      const { element, component } = await mount(ToastController, { values: { dismissLabel: 'Dismiss' } })
      const hides = hidesOf(element)
      await show(component, RENAME_FAILED)

      component.variantValue = 'danger'
      await settle()
      await jest.advanceTimersByTimeAsync(LONG * 10)

      expect(hides).toEqual([])
      expect(dismissButtonOf(element)).not.toBeNull()
    })

    test('a danger toast showing that becomes success leaves after its time', async () => {
      const { element, component } = await mount(ToastController, { variant: 'danger', values: { dismissLabel: 'Dismiss' } })
      const hides = hidesOf(element)
      await show(component)

      component.variantValue = 'success'
      await settle()
      await jest.advanceTimersByTimeAsync(SHORT)

      expect(hides).toEqual([{ reason: 'timeout', hadFocus: false }])
    })
  })

  describe('#durationValueChanged', () => {
    test('a toast showing that gets duration none stays', async () => {
      const { element, component } = await mount(ToastController, { values: { dismissLabel: 'Dismiss' } })
      const hides = hidesOf(element)
      await show(component)

      component.durationValue = 'none'
      await settle()
      await jest.advanceTimersByTimeAsync(LONG * 10)

      expect(hides).toEqual([])
    })
  })

  describe('#pause', () => {
    test.each(['pointerenter', 'focusin'])('%s pauses the time', async (pause) => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)

      boxOf(element).dispatchEvent(new Event(pause, { bubbles: true }))
      await jest.advanceTimersByTimeAsync(LONG)

      expect(hides).toEqual([])
    })
  })

  describe('#resume', () => {
    test.each([
      ['pointerenter', 'pointerleave'],
      ['focusin', 'focusout']
    ])('after %s, %s resumes the time with the time left', async (pause, resume) => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)
      await jest.advanceTimersByTimeAsync(SHORT - 2000)
      boxOf(element).dispatchEvent(new Event(pause, { bubbles: true }))
      await jest.advanceTimersByTimeAsync(LONG)

      boxOf(element).dispatchEvent(new Event(resume, { bubbles: true }))
      await jest.advanceTimersByTimeAsync(2000 - 1)
      expect(hides).toEqual([])
      await jest.advanceTimersByTimeAsync(1)
      expect(hides).toHaveLength(1)
    })

    test('the pointer leaving keeps it paused while focus is still inside', async () => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)

      boxOf(element).dispatchEvent(new Event('pointerenter'))
      boxOf(element).dispatchEvent(new Event('focusin', { bubbles: true }))
      boxOf(element).dispatchEvent(new Event('pointerleave'))
      await jest.advanceTimersByTimeAsync(LONG)

      expect(hides).toEqual([])
    })
  })

  describe('#connect', () => {
    test('a hidden page pauses the time until it is visible again', async () => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)
      await jest.advanceTimersByTimeAsync(SHORT - 2000)

      const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      await jest.advanceTimersByTimeAsync(LONG)
      expect(hides).toEqual([])

      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await jest.advanceTimersByTimeAsync(2000)
      expect(hides).toHaveLength(1)
    })

    test('a toast moved in the page starts its time again', async () => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)
      await jest.advanceTimersByTimeAsync(SHORT - 2000)

      const parent = element.parentElement
      element.remove()
      await settle()
      await jest.advanceTimersByTimeAsync(LONG)
      parent.append(element)
      await settle()

      await jest.advanceTimersByTimeAsync(SHORT - 1)
      expect(hides).toEqual([])
      await jest.advanceTimersByTimeAsync(1)
      expect(hides).toHaveLength(1)
    })
  })

  describe('#requestHide', () => {
    test('pressing dismiss fires hide with reason dismiss, and gives focus back to the element focused before', async () => {
      const { notices, toast, button } = await mountNotices()
      button.focus()
      notices.toastVariantValue = 'danger'
      notices.toastMessageValue = RENAME_FAILED
      await settle()

      dismissButtonOf(toast).focus()
      dismissButtonOf(toast).click()
      await settle()

      expect(cleared).toEqual([{ reason: 'dismiss', hadFocus: false }])
      expect(document.activeElement).toBe(button)
      expect(boxOf(toast)).toBeNull()
    })

    test('when the element focused before is gone, hadFocus tells the view to place focus', async () => {
      const { notices, toast, button } = await mountNotices()
      button.focus()
      notices.toastVariantValue = 'danger'
      notices.toastMessageValue = RENAME_FAILED
      await settle()
      button.remove()

      dismissButtonOf(toast).focus()
      dismissButtonOf(toast).click()

      expect(cleared).toEqual([{ reason: 'dismiss', hadFocus: true }])
    })

    test('the next message leaves by itself after a dismiss with the pointer over the box', async () => {
      const { notices, toast } = await mountNotices()
      notices.toastVariantValue = 'danger'
      notices.toastMessageValue = RENAME_FAILED
      await settle()
      boxOf(toast).dispatchEvent(new Event('pointerenter'))
      dismissButtonOf(toast).click()
      await settle()

      notices.toastVariantValue = 'success'
      notices.toastMessageValue = SAVED
      await settle()
      await jest.advanceTimersByTimeAsync(SHORT)

      expect(cleared).toEqual([{ reason: 'dismiss', hadFocus: false }, { reason: 'timeout', hadFocus: false }])
    })

    test('a dismiss pressed without focus on it leaves focus where it is', async () => {
      const { notices, toast } = await mountNotices()
      notices.toastVariantValue = 'danger'
      notices.toastMessageValue = RENAME_FAILED
      await settle()

      dismissButtonOf(toast).click()

      expect(cleared).toEqual([{ reason: 'dismiss', hadFocus: false }])
      expect(document.activeElement).toBe(document.body)
    })
  })

  describe('#disconnect', () => {
    test('clears its timer, so nothing fires once it is gone', async () => {
      const { element, component } = await mount(ToastController)
      const hides = hidesOf(element)
      await show(component)

      element.remove()
      await settle()

      await jest.advanceTimersByTimeAsync(LONG)
      expect(hides).toEqual([])
    })

    test('stops listening to the page\'s visibility', async () => {
      const { element } = await mount(ToastController)
      const removeListener = jest.spyOn(document, 'removeEventListener')

      element.remove()
      await settle()

      expect(removeListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    })
  })
})
