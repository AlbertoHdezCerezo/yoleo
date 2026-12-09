/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { LabelController } from '../../../src/components/common/label_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const BASE_LOOK = ['tw:inline-flex', 'tw:items-center', 'tw:whitespace-nowrap', 'tw:border', 'tw:font-ui', 'tw:font-semibold', 'tw:tabular-nums']
const MEDIUM_SIZE = ['tw:h-5.5', 'tw:px-1.75', 'tw:gap-1', 'tw:text-xs']
const DEFAULT_LOOK = ['tw:border-line', 'tw:bg-surface', 'tw:text-ink-muted']
const CHECK = { values: { name: 'check' } }
const TOKEN = { values: { removeLabel: 'Remove filter: Failed' }, slots: { default: 'Failed' } }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const classesOf = element => [...element.classList]
// the plain classes for a background, as opposed to ones behind a variant like tw:data-[solid=true]:
const plainBackgroundsOf = element => classesOf(element).filter(name => name.startsWith('tw:bg-'))
const iconsOf = element => [...element.querySelectorAll('[data-controller="yo-common--icon"]')]
const removeButtonOf = element => element.querySelector('button')

// A view with a filter in use, as a list will have: it removes the filter when the token asks.
const removed = []
class Filters extends BaseComponent {
  static {
    this.identifier = 'yo-test--filters'
  }

  static template () {
    return html`${LabelController.render({ ...TOKEN, actions: { remove: this.boundMethodToChildComponent('removeFailedFilter') } })}`
  }

  removeFailedFilter () {
    removed.push('Failed')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountFilters = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Filters.identifier, Filters)
  render(Filters.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-common--label"]')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  removed.length = 0
})

describe('Label', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a span with the medium size and the default look, its text, and no button', async () => {
      const { element } = await mount(LabelController, { slots: { default: 'PDF' } })

      expect(element.localName).toBe('span')
      expect(element.dataset.variant).toBe('default')
      expect(element.dataset.size).toBe('medium')
      expect(element.dataset.solid).toBe('false')
      expect(classesOf(element)).toEqual(expect.arrayContaining([...BASE_LOOK, ...MEDIUM_SIZE, ...DEFAULT_LOOK]))
      expect(classesOf(element).some(name => name.includes('shadow'))).toBe(false)
      expect(element.textContent.trim()).toBe('PDF')
      expect(removeButtonOf(element)).toBeNull()
    })

    test.each([
      ['small', ['tw:h-4.5', 'tw:px-1.25', 'tw:gap-0.75', 'tw:text-[11px]']],
      ['large', ['tw:h-6.5', 'tw:px-2.25', 'tw:gap-1.5', 'tw:text-[13px]']]
    ])('the %s size adds its classes and writes data-size', async (size, classes) => {
      const { element } = await mount(LabelController, { size, slots: { default: 'PDF' } })

      expect(element.dataset.size).toBe(size)
      expect(classesOf(element)).toEqual(expect.arrayContaining(classes))
    })

    test.each([
      ['emphasis', ['tw:border-edge', 'tw:bg-surface', 'tw:text-ink']],
      ['pending', ['tw:border-dashed', 'tw:border-ink-muted', 'tw:bg-transparent', 'tw:text-ink-muted']],
      ['success', ['tw:border-success', 'tw:bg-success-tint', 'tw:text-success']],
      ['attention', ['tw:border-attention', 'tw:bg-attention-tint', 'tw:text-attention']],
      ['danger', ['tw:border-danger', 'tw:bg-danger-tint', 'tw:text-danger']]
    ])('the %s variant adds its classes and writes data-variant', async (variant, classes) => {
      const { element } = await mount(LabelController, { variant, slots: { default: 'Waiting', leadingVisual: CHECK } })

      expect(element.dataset.variant).toBe(variant)
      expect(classesOf(element)).toEqual(expect.arrayContaining(classes))
      expect(plainBackgroundsOf(element)).toHaveLength(1)
    })

    test.each([
      ['emphasis', 'tw:bg-surface', ['tw:data-[solid=true]:bg-ink', 'tw:data-[solid=true]:text-on-ink']],
      ['success', 'tw:bg-success-tint', ['tw:data-[solid=true]:bg-success', 'tw:data-[solid=true]:text-success-on']],
      ['attention', 'tw:bg-attention-tint', ['tw:data-[solid=true]:bg-attention', 'tw:data-[solid=true]:text-attention-on']],
      ['danger', 'tw:bg-danger-tint', ['tw:data-[solid=true]:bg-danger', 'tw:data-[solid=true]:text-danger-on']]
    ])('solid %s writes data-solid, keeping its plain tint and its fill behind it', async (variant, tint, fill) => {
      const { element } = await mount(LabelController, { variant, solid: true, slots: { default: 'Failed', leadingVisual: CHECK } })

      expect(element.dataset.solid).toBe('true')
      expect(classesOf(element)).toEqual(expect.arrayContaining(fill))
      expect(plainBackgroundsOf(element)).toEqual([tint])
    })

    test.each(['default', 'pending'])('solid with the %s variant is refused', (variant) => {
      const error = errorFrom(() => LabelController.render({ variant, solid: true, slots: { default: 'PDF' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--label')
    })

    test.each(['success', 'attention', 'danger'])('the %s variant without a leading visual is refused', (variant) => {
      const error = errorFrom(() => LabelController.render({ variant, slots: { default: 'Failed' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--label')
    })

    test('a leading visual is a small icon before the text, hidden from screen readers', async () => {
      const { element } = await mount(LabelController, { variant: 'danger', slots: { default: 'Failed', leadingVisual: { values: { name: 'no-access' } } } })
      const [icon] = iconsOf(element)

      expect(element.firstElementChild).toBe(icon)
      expect(icon.dataset.size).toBe('small')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect(element.textContent.trim()).toBe('Failed')
    })

    test('a trailing visual is a small icon after the text, whatever size the caller passed', async () => {
      const { element } = await mount(LabelController, { slots: { default: 'arxiv.org', trailingVisual: { size: 'medium', values: { name: 'external' } } } })
      const [icon] = iconsOf(element)

      expect(element.lastElementChild).toBe(icon)
      expect(icon.dataset.size).toBe('small')
    })

    test.each([
      ['text', 'folder'],
      ['an icon name outside the set', { values: { name: 'rocket' } }]
    ])('refuses %s as a visual', (_, leadingVisual) => {
      expect(() => LabelController.render({ slots: { default: '/YoLeo/Papers', leadingVisual } })).toThrow(ArgumentError)
    })

    test('refuses a missing default slot', () => {
      expect(() => LabelController.render()).toThrow(ArgumentError)
    })

    test('renders only as a span', () => {
      expect(() => LabelController.render({ tag: 'button', slots: { default: 'PDF' } })).toThrow(ArgumentError)
    })

    test('with removeLabel, adds an extra small invisible IconButton with the x icon, named by a label tooltip of those words', async () => {
      const { element } = await mount(LabelController, { id: 'failed-filter', ...TOKEN })
      const button = removeButtonOf(element)
      const bubble = document.getElementById('failed-filter-remove-tooltip-bubble')

      expect(button.dataset.controller).toBe('yo-common--icon-button')
      expect({ ...button.dataset }).toEqual(expect.objectContaining({ variant: 'invisible', size: 'xsmall' }))
      expect(button.querySelector('[data-controller="yo-common--icon"]').dataset.size).toBe('small')
      expect(button.querySelector('[data-controller="yo-common--tooltip"]').getAttribute('data-yo-common--tooltip-type-value')).toBe('label')
      expect(button.getAttribute('aria-labelledby')).toBe('failed-filter-remove-tooltip-bubble')
      expect(bubble.textContent.trim()).toBe('Remove filter: Failed')
    })

    test('without an id, the remove button points at the bubble from the generated id', async () => {
      const { element } = await mount(LabelController, TOKEN)
      const bubbleId = removeButtonOf(element).getAttribute('aria-labelledby')

      expect(bubbleId).toBe(`${element.id}-remove-tooltip-bubble`)
      expect(document.getElementById(bubbleId).textContent.trim()).toBe('Remove filter: Failed')
    })

    test('removeLabel with a trailing visual is refused', () => {
      const error = errorFrom(() => LabelController.render({ ...TOKEN, slots: { ...TOKEN.slots, trailingVisual: CHECK } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--label')
    })
  })

  describe('#requestRemove', () => {
    test('pressing the remove button runs the caller\'s method once', async () => {
      const element = await mountFilters()

      removeButtonOf(element).click()

      expect(removed).toEqual(['Failed'])
    })

    test('a click on the label\'s text never reaches the caller\'s method', async () => {
      const element = await mountFilters()

      element.click()

      expect(removed).toEqual([])
    })

    test('a click on the remove button\'s tooltip never reaches the caller\'s method', async () => {
      const element = await mountFilters()

      element.querySelector('[role="tooltip"]').click()

      expect(removed).toEqual([])
    })
  })
})
