/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { PickerFolder } from '../../../../src/lib/ui_framework/components/folder_picker_component.js'
import { DownloadFormComponent } from '../../../../src/app/components/new_download/download_form_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const TITLE = 'Attention Is All You Need'
const PREVIEW = { values: { title: TITLE, facts: ['PDF', '2.2 MB'], site: 'arxiv.org', readingLabel: 'Reading the document…' } }
const nameField = (name = TITLE) => ({
  layout: 'horizontal',
  labelWidth: 'narrow',
  invalid: name === '',
  slots: {
    label: 'Name',
    textInput: { variant: 'inPlace', values: { value: name } },
    validation: name === '' ? { variant: 'danger', slots: { default: 'Give the document a name.' } } : null
  }
})
const FOLDER = {
  layout: 'horizontal',
  labelWidth: 'narrow',
  slots: {
    label: 'Folder',
    folderPicker: {
      values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: [new PickerFolder({ id: 'root', name: 'My files', path: '/', children: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })] })] },
      slots: { hint: 'Only folders are listed, never your documents.' }
    }
  }
}
const FLAGS = {
  slots: {
    checkboxes: [
      { values: { checked: true }, slots: { default: 'Always use this folder for arxiv.org' } },
      { slots: { default: 'Make it the default folder' } }
    ]
  }
}
const CHECKS = { values: { label: 'Things to check' }, slots: { checks: [{ slots: { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' } }] } }
const NOTE = { variant: 'attention', slots: { default: 'Not connected to the reMarkable cloud: YoLeo sends it when it’s back.' } }
const SUBMIT = { values: { loadingAnnouncement: 'Starting the download' }, slots: { default: 'Download to reMarkable' } }
const OUTCOME = {
  slots: {
    title: 'Download started',
    details: { slots: { items: [{ slots: { term: 'Name', default: TITLE } }] } },
    default: 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.',
    follow: 'Follow it in YoLeo'
  }
}
const SLOTS = { preview: PREVIEW, name: nameField(), folder: FOLDER, submit: SUBMIT, outcome: OUTCOME }
const GAPS = { popup: 'tw:gap-7', sidePanel: 'tw:gap-7', manager: 'tw:gap-7', widget: 'tw:gap-4' }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const withSlots = (slots = {}, args = {}) => ({ ...args, slots: { ...SLOTS, ...slots } })
const componentsOf = (element, name) => [...element.querySelectorAll(`[data-component$="--${name}"]`)]
const componentOf = (element, name) => componentsOf(element, name)[0]
const submitOf = element => element.querySelector('button[type="submit"]')
const nameInputOf = element => componentOf(element, 'text-input').querySelector('input')

// The view that shows the form, as New download will: it passes its phase and name, and starts the download on send.
const sent = []
class NewDownloadView extends BaseComponent {
  static {
    this.identifier = 'yo-test--new-download-view'
    this.prop('phase')
    this.prop('name')
  }

  static template () {
    return html`${DownloadFormComponent.render({
      id: 'form',
      phase: this.phase,
      slots: { ...SLOTS, name: nameField(this.name) },
      actions: { send: this.boundMethodToChildComponent('startDownload') }
    })}`
  }

  startDownload (event) {
    sent.push(event)
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
/**
 * Renders the view, and renders it again with each call of the function it returns, as its own render would.
 *
 * @param {{ phase?: string, name?: string }} [props]
 * @returns {Promise<{ form: HTMLFormElement, rerender: (props: object) => Promise<void> }>}
 */
const mountView = async ({ phase = 'ready', name = TITLE } = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(NewDownloadView.identifier, NewDownloadView)
  const draw = props => render(NewDownloadView.render({ props }), container)
  draw({ phase, name })
  await application.start()
  return {
    form: container.querySelector('form'),
    rerender: async props => {
      draw({ phase, name, ...props })
      await nextTick()
    }
  }
}

describe('DownloadForm', () => {
  beforeAll(() => {
    // the folder picker's tree rows measure their labels
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })
  afterEach(() => {
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
    sent.length = 0
    document.activeElement?.blur()
  })

  describe('.render', () => {
    test('ready renders a form named by the preview\'s title: the preview, the fields, the optional parts and the button', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({ flags: FLAGS, checks: CHECKS, note: NOTE }))
      const [preview, body] = element.children
      const [fields, checks, note, submit] = body.children

      expect(element.localName).toBe('form')
      expect(element.dataset).toMatchObject({ surface: 'popup', phase: 'ready', blocked: 'false' })
      expect(document.getElementById(element.getAttribute('aria-labelledby')).textContent).toBe(TITLE)
      expect(preview.dataset.component).toBe('new-download--document-preview')
      expect(preview.dataset.reading).toBe('false')
      expect([...fields.children].map(child => child.dataset.component ?? child.firstElementChild.dataset.component))
        .toEqual(['ui--form-control', 'ui--form-control', 'ui--checkbox-group'])
      expect(checks.dataset.component).toBe('new-download--download-checks')
      expect(note.dataset.component).toBe('ui--inline-message')
      expect(submit).toBe(submitOf(element))
      expect(submit.textContent).toContain('Download to reMarkable')
      expect(componentOf(element, 'download-outcome')).toBeUndefined()
    })

    test('without the optional parts, ready renders the preview, the two fields and the button', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots())
      const [fields, submit] = element.children[1].children

      expect(fields.children).toHaveLength(2)
      expect(submit).toBe(submitOf(element))
    })

    test('reading renders the preview alone, reading, and the form has no name yet', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({}, { phase: 'reading' }))

      expect(element.children).toHaveLength(1)
      expect(element.firstElementChild.dataset.component).toBe('new-download--document-preview')
      expect(element.firstElementChild.dataset.reading).toBe('true')
      expect(element.hasAttribute('aria-labelledby')).toBe(false)
    })

    test('starting makes the button loading, and the fields and the flags inactive', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({ flags: FLAGS }, { phase: 'starting' }))

      expect(componentOf(element, 'button').dataset.loading).toBe('true')
      expect(componentsOf(element, 'form-control').map(field => field.dataset.inactive)).toEqual(['true', 'true'])
      expect(componentOf(element, 'checkbox-group').dataset.inactive).toBe('true')
    })

    test('ready leaves the button and the fields as they are', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({ flags: FLAGS }))

      expect(componentOf(element, 'button').dataset.loading).toBe('false')
      expect(componentsOf(element, 'form-control').map(field => field.dataset.inactive)).toEqual(['false', 'false'])
      expect(componentOf(element, 'checkbox-group').dataset.inactive).toBe('false')
    })

    test('started renders the outcome alone', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({}, { phase: 'started' }))

      expect(element.children).toHaveLength(1)
      expect(element.firstElementChild.dataset.component).toBe('new-download--download-outcome')
      expect(element.hasAttribute('aria-labelledby')).toBe(false)
    })

    test.each([
      ['popup', 'medium', 'roomy'],
      ['sidePanel', 'medium', 'roomy'],
      ['manager', 'large', 'roomy'],
      ['widget', 'small', 'compact']
    ])('%s sets the preview\'s size to %s, the spacing, and the outcome\'s spacing to %s', async (surface, size, spacing) => {
      const { element } = await mount(DownloadFormComponent, withSlots({}, { surface }))
      const { element: started } = await mount(DownloadFormComponent, withSlots({}, { surface, phase: 'started' }))

      expect(element.dataset.surface).toBe(surface)
      expect(element.classList).toContain(GAPS[surface])
      expect(componentOf(element, 'document-preview').dataset.size).toBe(size)
      expect(componentOf(started, 'download-outcome').dataset.spacing).toBe(spacing)
    })

    test('the button is a primary, full-width submit button with the download icon', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots())
      const button = componentOf(element, 'button')

      expect(button).toBe(submitOf(element))
      expect(button.dataset).toMatchObject({ variant: 'primary', block: 'true' })
      expect(componentOf(button, 'icon').getAttribute('data-yo-ui--icon-name-value')).toBe('download')
    })

    test('blocked turns the button to the default variant', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({ submit: { ...SUBMIT, slots: { default: 'Try again' } } }, { blocked: true }))

      expect(element.dataset.blocked).toBe('true')
      expect(componentOf(element, 'button').dataset.variant).toBe('default')
    })

    test('the flags are named by the Folder field\'s label, and line up with the fields', async () => {
      const { element } = await mount(DownloadFormComponent, withSlots({ flags: FLAGS }))
      const flags = componentOf(element, 'checkbox-group')

      expect(document.getElementById(flags.getAttribute('aria-labelledby'))).toBe(componentsOf(element, 'form-control')[1].querySelector('label'))
      expect(flags.parentElement.classList).toContain('tw:pl-14')
    })

    test.each([
      ['ready without its Name', 'ready', { name: null }],
      ['ready without its Folder', 'ready', { folder: null }],
      ['ready without its button', 'ready', { submit: null }],
      ['starting without its Name', 'starting', { name: null }],
      ['starting without its button', 'starting', { submit: null }],
      ['started without its outcome', 'started', { outcome: null }]
    ])('%s is refused', (_, phase, slots) => {
      const error = errorFrom(() => DownloadFormComponent.render(withSlots(slots, { phase })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-new-download--download-form')
    })

    test('reading needs only the preview', () => {
      expect(() => DownloadFormComponent.render({ phase: 'reading', slots: { preview: PREVIEW } })).not.toThrow()
    })

    test('without the preview, it is refused', () => {
      const error = errorFrom(() => DownloadFormComponent.render(withSlots({ preview: null })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-new-download--download-form')
    })
  })

  describe('#send', () => {
    test('pressing the button runs send without the page navigating', async () => {
      const { form } = await mountView()
      submitOf(form).click()

      expect(sent).toHaveLength(1)
      expect(sent[0].type).toBe('submit')
      expect(sent[0].defaultPrevented).toBe(true)
    })

    test('submitting from the Name field, as Enter does, runs send', async () => {
      const { form } = await mountView()
      nameInputOf(form).focus()
      form.requestSubmit()

      expect(sent).toHaveLength(1)
      expect(sent[0].defaultPrevented).toBe(true)
    })

    test('while starting, the loading button sends nothing', async () => {
      const { form } = await mountView({ phase: 'starting' })
      submitOf(form).click()

      expect(sent).toHaveLength(0)
    })

    test('sending with the name left empty shows its message and moves focus to the Name field', async () => {
      const { form } = await mountView({ name: '' })

      expect(componentOf(form, 'inline-message')).toBeUndefined()

      submitOf(form).focus()
      submitOf(form).click()
      await nextTick()

      expect(componentOf(form, 'inline-message').dataset.variant).toBe('danger')
      expect(nameInputOf(form).getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(nameInputOf(form))
    })

    test('sending a valid form leaves focus where it is', async () => {
      const { form } = await mountView()
      submitOf(form).focus()
      submitOf(form).click()
      await nextTick()

      expect(document.activeElement).toBe(submitOf(form))
    })
  })

  describe('#phaseValueChanged', () => {
    test('when the outcome replaces the form, focus on the button moves to the follow button', async () => {
      const { form, rerender } = await mountView({ phase: 'starting' })
      submitOf(form).focus()

      await rerender({ phase: 'started' })

      expect(document.activeElement).toBe(componentOf(form, 'download-outcome').querySelector('button'))
    })

    test('focus outside the form stays there', async () => {
      const { rerender } = await mountView({ phase: 'starting' })
      const outside = document.createElement('input')
      document.body.append(outside)
      outside.focus()

      await rerender({ phase: 'started' })

      expect(document.activeElement).toBe(outside)
      outside.remove()
    })

    test('a form that connects started leaves focus alone', async () => {
      const { form } = await mountView({ phase: 'started' })
      await nextTick()

      expect(form.contains(document.activeElement)).toBe(false)
    })

    test('a new link read starts the fields untouched', async () => {
      const { form, rerender } = await mountView({ name: '' })
      submitOf(form).click()
      await nextTick()

      await rerender({ phase: 'reading' })
      await rerender({ phase: 'ready' })

      expect(componentOf(form, 'inline-message')).toBeUndefined()
    })
  })
})
