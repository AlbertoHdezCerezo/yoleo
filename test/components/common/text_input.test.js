/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TextInputController, BOX, SIZE, STATES } from '../../../src/components/common/text_input_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const LABELLED = { values: { label: 'Search downloads' } }
const SEARCH_ICON = { values: { name: 'search' } }
const CLEAR = { values: { label: 'Clear the search' }, slots: { icon: { values: { name: 'x' } } } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const classesOf = classes => classes.split(' ')
const inputOf = element => element.querySelector('input')
const iconsOf = element => [...element.querySelectorAll('svg')]
const iconButtonOf = element => element.querySelector('[data-controller~="yo-common--icon-button"]')

// A list's search field, as Dp07 will be: it records which of its methods the field's actions ran.
const seen = []
class DownloadsSearch extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads-search'
  }

  static template () {
    return TextInputController.render({
      size: 'small',
      values: { type: 'search', label: 'Search downloads' },
      actions: {
        input: this.boundMethodToChildComponent('search'),
        change: this.boundMethodToChildComponent('commit'),
        leave: this.boundMethodToChildComponent('leave')
      }
    })
  }

  search (event) { seen.push(['search', event.target.value]) }
  commit (event) { seen.push(['commit', event.target.value]) }
  leave () { seen.push(['leave']) }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDownloadsSearch = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(DownloadsSearch.identifier, DownloadsSearch)
  render(DownloadsSearch.render(), container)
  await application.start()
  return inputOf(container)
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  seen.length = 0
})

describe('TextInput', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a div in the group, with the defaults in data attributes', async () => {
      const { element } = await mount(TextInputController, LABELLED)

      expect(element.localName).toBe('div')
      expect(element.classList).toContain('tw:group/text-input')
      expect({ ...element.dataset }).toEqual(expect.objectContaining({
        variant: 'default', size: 'medium', invalid: 'false', inactive: 'false', readonly: 'false'
      }))
    })

    test('holds a text input with no autocomplete, drawn as the box', async () => {
      const { element } = await mount(TextInputController, LABELLED)
      const input = inputOf(element)

      expect(element.querySelectorAll('input')).toHaveLength(1)
      expect(input.getAttribute('type')).toBe('text')
      expect(input.getAttribute('autocomplete')).toBe('off')
      expect(input.hasAttribute('readonly')).toBe(false)
      expect(input.hasAttribute('inputmode')).toBe(false)
      expect(input.hasAttribute('placeholder')).toBe(false)
      ;[BOX, SIZE, STATES, 'tw:pr-3 tw:data-[trailing=true]:pr-10'].flatMap(classesOf)
        .forEach(name => expect(input.classList).toContain(name))
      expect(iconsOf(element)).toEqual([])
    })

    test.each([
      ['small', 'tw:group-data-[size=small]/text-input:h-7.5', 'tw:group-data-[size=small]/text-input:not-data-[trailing=true]:pr-2.5'],
      ['medium', 'tw:h-9.5', 'tw:pr-3'],
      ['large', 'tw:group-data-[size=large]/text-input:h-11', 'tw:group-data-[size=large]/text-input:not-data-[trailing=true]:pr-3.5']
    ])('%s sets data-size, which the input\'s height and right padding sit behind', async (size, height, right) => {
      const { element } = await mount(TextInputController, { ...LABELLED, size })

      expect(element.dataset.size).toBe(size)
      expect(inputOf(element).classList).toContain(height)
      expect(inputOf(element).classList).toContain(right)
    })

    test('type, value and placeholder reach the input', async () => {
      const { element } = await mount(TextInputController, {
        values: { type: 'url', label: 'Link to a PDF or EPUB', value: 'https://arxiv.org/pdf/1706.03762', placeholder: 'Paste a link' }
      })
      const input = inputOf(element)

      expect(input.getAttribute('type')).toBe('url')
      expect(input.value).toBe('https://arxiv.org/pdf/1706.03762')
      expect(input.getAttribute('placeholder')).toBe('Paste a link')
    })

    test('a leading visual makes room on the left: the input gets data-leading', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, slots: { leadingVisual: SEARCH_ICON } })
      const input = inputOf(element)
      const [icon] = iconsOf(element)

      expect(input.dataset).toMatchObject({ leading: 'true', trailing: 'false' })
      expect(input.classList).toContain('tw:data-[leading=true]:pl-9')
      expect(input.classList).toContain('tw:group-data-[size=small]/text-input:not-data-[leading=true]:pl-2.5')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect(icon.classList).toContain('tw:absolute')
      expect(icon.classList).toContain('tw:left-3')
    })

    test.each([
      ['a trailing visual', { trailingVisual: SEARCH_ICON }],
      ['a trailing action', { trailingAction: CLEAR }]
    ])('%s makes room on the right: the input gets data-trailing', async (_, slots) => {
      const { element } = await mount(TextInputController, { ...LABELLED, slots })
      const input = inputOf(element)

      expect(input.dataset).toMatchObject({ leading: 'false', trailing: 'true' })
      expect(input.classList).toContain('tw:data-[trailing=true]:pr-10')
    })

    test('a trailing action is an invisible small IconButton named by the caller\'s label', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, slots: { trailingAction: CLEAR } })
      const button = iconButtonOf(element)

      expect(button.dataset).toMatchObject({ variant: 'invisible', size: 'small', inactive: 'false' })
      expect(button.getAttribute('data-yo-common--icon-button-label-value')).toBe('Clear the search')
      expect(button.classList).toContain('tw:absolute')
      expect(button.classList).toContain('tw:group-data-[size=small]/text-input:max-h-7')
    })

    test('a trailing action is inactive when the field is', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, inactive: true, slots: { trailingAction: CLEAR } })

      expect(iconButtonOf(element).getAttribute('aria-disabled')).toBe('true')
    })

    test('label names the input', async () => {
      const { element } = await mount(TextInputController, LABELLED)

      expect(inputOf(element).getAttribute('aria-label')).toBe('Search downloads')
    })

    test('inputId, describedby and required tie the input to a label elsewhere', async () => {
      const { element } = await mount(TextInputController, {
        values: { inputId: 'download-name', describedby: 'download-name-message', required: true }
      })
      const input = inputOf(element)

      expect(input.id).toBe('download-name')
      expect(input.getAttribute('aria-describedby')).toBe('download-name-message')
      expect(input.getAttribute('aria-required')).toBe('true')
      expect(input.hasAttribute('aria-label')).toBe(false)
    })

    test('with neither a label nor an inputId, it is refused', () => {
      const error = errorFrom(() => TextInputController.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--text-input')
    })

    test('invalid: the element says so, which turns the edge red, and the input is aria-invalid', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, invalid: true })
      const input = inputOf(element)

      expect(element.dataset.invalid).toBe('true')
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(input.classList).toContain('tw:group-data-[invalid=true]/text-input:border-danger')
    })

    test('without a state, the input has no ARIA state', async () => {
      const { element } = await mount(TextInputController, LABELLED)
      const input = inputOf(element)

      expect(input.hasAttribute('aria-invalid')).toBe(false)
      expect(input.hasAttribute('aria-disabled')).toBe(false)
      expect(input.hasAttribute('aria-required')).toBe(false)
    })

    test('inactive: the input is aria-disabled and readonly, not disabled, and stays focusable', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, inactive: true })
      const input = inputOf(element)

      expect(element.dataset.inactive).toBe('true')
      expect(input.getAttribute('aria-disabled')).toBe('true')
      expect(input.hasAttribute('readonly')).toBe(true)
      expect(input.hasAttribute('disabled')).toBe(false)
      input.focus()
      expect(document.activeElement).toBe(input)
    })

    test('inactive and invalid together are refused', () => {
      const error = errorFrom(() => TextInputController.render({ ...LABELLED, inactive: true, invalid: true }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--text-input')
    })

    test('readonly: the input is readonly only', async () => {
      const { element } = await mount(TextInputController, { ...LABELLED, readonly: true })
      const input = inputOf(element)

      expect(element.dataset.readonly).toBe('true')
      expect(input.hasAttribute('readonly')).toBe(true)
      expect(input.hasAttribute('aria-disabled')).toBe(false)
    })

    test('inPlace: draws the name editable in place, with a pencil', async () => {
      const { element } = await mount(TextInputController, { variant: 'inPlace', values: { inputId: 'name', value: 'Attention Is All You Need' } })
      const input = inputOf(element)
      const [pencil] = iconsOf(element)

      expect(element.dataset.variant).toBe('inPlace')
      expect(input.classList).toContain('tw:border-dashed')
      expect(input.classList).toContain('tw:font-content')
      expect(input.classList).not.toContain('tw:bg-surface')
      expect(input.classList).not.toContain('tw:border-edge')
      expect(pencil.getAttribute('aria-hidden')).toBe('true')
      expect(pencil.innerHTML).not.toBe('')
    })

    test.each([
      ['a size', { size: 'small' }],
      ['a leading visual', { slots: { leadingVisual: SEARCH_ICON } }],
      ['a trailing visual', { slots: { trailingVisual: SEARCH_ICON } }],
      ['a trailing action', { slots: { trailingAction: CLEAR } }]
    ])('inPlace with %s is refused', (_, options) => {
      const error = errorFrom(() => TextInputController.render({ ...LABELLED, variant: 'inPlace', ...options }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--text-input')
    })

    test('a trailing visual with a trailing action is refused', () => {
      const error = errorFrom(() => TextInputController.render({ ...LABELLED, slots: { trailingVisual: SEARCH_ICON, trailingAction: CLEAR } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--text-input')
    })

    test.each(['password', 'email', 'number'])('type %p is refused', (type) => {
      expect(() => TextInputController.render({ values: { label: 'Name', type } })).toThrow(ArgumentError)
    })

    test.each(['decimal', 'email', 'text'])('inputmode %p is refused', (inputmode) => {
      expect(() => TextInputController.render({ values: { label: 'Size limit in MB', inputmode } })).toThrow(ArgumentError)
    })

    test('inputmode numeric keeps the text type', async () => {
      const { element } = await mount(TextInputController, { values: { label: 'Size limit in MB', inputmode: 'numeric' } })
      const input = inputOf(element)

      expect(input.getAttribute('type')).toBe('text')
      expect(input.getAttribute('inputmode')).toBe('numeric')
    })

    test.each([
      ['text', 'Search'],
      ['raw SVG', html`<svg viewBox="0 0 16 16"></svg>`],
      ['an unknown icon name', { values: { name: 'magnifier' } }]
    ])('%s as a visual is refused', (_, visual) => {
      expect(() => TextInputController.render({ ...LABELLED, slots: { leadingVisual: visual } })).toThrow(ArgumentError)
    })

    test('renders only as a div', () => {
      expect(() => TextInputController.render({ ...LABELLED, tag: 'span' })).toThrow(ArgumentError)
    })
  })

  describe('#valueValueChanged', () => {
    test('rendering again with the same value keeps what the user typed, and the caret', async () => {
      const { element } = await mount(TextInputController, LABELLED)
      const input = inputOf(element)
      input.value = 'attention'
      input.setSelectionRange(3, 3)

      render(TextInputController.render({ ...LABELLED, invalid: true }), element.parentElement)
      await nextTick()

      expect(element.dataset.invalid).toBe('true')
      expect(input.value).toBe('attention')
      expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3])
    })

    test('a new value replaces what is in the input', async () => {
      const { element } = await mount(TextInputController, LABELLED)
      const input = inputOf(element)
      input.value = 'attention'

      render(TextInputController.render({ values: { label: 'Search downloads', value: 'arxiv' } }), element.parentElement)
      await nextTick()

      expect(input.value).toBe('arxiv')
    })
  })

  describe('#inactiveValue', () => {
    test('set while invalid, is reported, and the last good render stays', async () => {
      const { element, component } = await mount(TextInputController, { ...LABELLED, invalid: true })
      const reported = []
      component.application.handleError = (error) => reported.push(error)

      component.inactiveValue = true
      await nextTick()

      expect(reported).toEqual([expect.any(ArgumentError)])
      expect(inputOf(element).hasAttribute('aria-disabled')).toBe(false)
      expect(inputOf(element).hasAttribute('readonly')).toBe(false)
    })
  })

  describe('#input', () => {
    test('runs the caller\'s method on every change while typing', async () => {
      const input = await mountDownloadsSearch()

      input.value = 'arx'
      input.dispatchEvent(new window.InputEvent('input', { bubbles: true }))

      expect(seen).toEqual([['search', 'arx']])
    })
  })

  describe('#change', () => {
    test('runs the caller\'s method when the value was changed', async () => {
      const input = await mountDownloadsSearch()

      input.value = 'arxiv'
      input.dispatchEvent(new window.Event('change', { bubbles: true }))

      expect(seen).toEqual([['commit', 'arxiv']])
    })
  })

  describe('#leave', () => {
    test('runs the caller\'s method when focus leaves the field', async () => {
      const input = await mountDownloadsSearch()
      input.focus()

      input.blur()

      expect(seen).toEqual([['leave']])
    })
  })
})
