/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { SearchFilterBarController } from '../../../src/components/common/search_filter_bar_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const LABELS = { searchLabel: 'Search downloads', filterLabel: 'Filter', clearLabel: 'Clear filters' }
const MENU = { slots: { groups: [{ slots: { title: 'State', items: [{ slots: { default: 'Failed' } }] } }] } }
const token = name => ({ slots: { default: name }, values: { removeLabel: `Remove filter ${name}` } })

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentsIn = (element, name) => [...element.querySelectorAll(`[data-controller="yo-common--${name}"]`)]
const searchFieldOf = element => element.querySelector('input')
const filterButtonOf = element => element.querySelector('[aria-haspopup="menu"]')
const tokensOf = element => componentsIn(element, 'label')
const removeButtonOf = label => label.querySelector('button')
const clearButtonOf = element => componentsIn(element, 'button').find(button => button.textContent.includes(LABELS.clearLabel))
const iconNameOf = element => element.querySelector('[data-controller="yo-common--icon"]').getAttribute('data-yo-common--icon-name-value')
const counterOf = button => button.querySelector('[data-controller="yo-common--counter"]')
const nextRender = () => new Promise(resolve => setTimeout(resolve))

// A list's view, as the areas will have: it keeps the query and the filters, and renders the bar again without
// the filters it removes.
const calls = []
class Filters extends BaseComponent {
  static {
    this.identifier = 'yo-test--filters'
    this.value('filters', StimulusValueTypes.Array, { default: [] })
    this.value('withMenu', StimulusValueTypes.Boolean, { default: true })
  }

  static template () {
    return html`${SearchFilterBarController.render({
      values: LABELS,
      slots: {
        menu: this.withMenu ? MENU : undefined,
        tokens: this.filters.map(name => ({
          ...token(name),
          data: { filter: name },
          actions: { remove: this.boundMethodToChildComponent('removeFilter') }
        }))
      },
      actions: {
        search: this.boundMethodToChildComponent('searchChanged'),
        clear: this.boundMethodToChildComponent('clearFilters')
      }
    })}`
  }

  searchChanged (event) {
    calls.push(['search', event.target.value])
  }

  removeFilter (event) {
    const removed = event.currentTarget.dataset.filter
    calls.push(['remove', removed])
    this.filtersValue = this.filtersValue.filter(name => name !== removed)
  }

  clearFilters () {
    calls.push(['clear'])
    this.filtersValue = []
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountFilters = async ({ filters, withMenu = true }) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Filters.identifier, Filters)
  render(Filters.render({ values: { filters, withMenu } }), container)
  await application.start()
  return container.querySelector('[data-controller="yo-common--search-filter-bar"]')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  calls.length = 0
})

describe('SearchFilterBar', () => {
  // A focused remove button opens its tooltip, a popover jsdom doesn't have. Stopping a test's application doesn't
  // disconnect its components, so a focused button keeps listening: blurred here, while the stand-ins are there,
  // since this block's hooks run before the applications stop.
  beforeEach(stubPopoverMethods)
  afterEach(() => {
    document.activeElement?.blur()
    restorePopoverMethods()
  })

  describe('.render', () => {
    test('renders a div with the bar\'s padding and rule, and a small search field named by searchLabel with query', async () => {
      const { element } = await mount(SearchFilterBarController, { values: { searchLabel: 'Search downloads', query: 'quarterly' } })
      const [field] = componentsIn(element, 'text-input')
      const input = searchFieldOf(element)

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:px-8', 'tw:py-4', 'tw:border-b', 'tw:border-line']))
      expect(field.dataset.size).toBe('small')
      expect(field.classList).toContain('tw:flex-1')
      expect(input.type).toBe('search')
      expect(input.getAttribute('aria-label')).toBe('Search downloads')
      expect(input.placeholder).toBe('Search downloads')
      expect(input.value).toBe('quarterly')
      expect(iconNameOf(field)).toBe('search')
    })

    test('without menu and tokens, renders the search field alone', async () => {
      const { element } = await mount(SearchFilterBarController, { values: { searchLabel: 'Search sites' } })

      expect(filterButtonOf(element)).toBeNull()
      expect(componentsIn(element, 'menu')).toEqual([])
      expect(element.querySelector('ul')).toBeNull()
      expect(componentsIn(element, 'button')).toEqual([])
    })

    test('with menu, renders the Filter button as the menu\'s trigger, after the search field', async () => {
      const { element } = await mount(SearchFilterBarController, { values: LABELS, slots: { menu: MENU } })
      const [menu] = componentsIn(element, 'menu')
      const button = filterButtonOf(element)
      const list = element.querySelector('[role="menu"]')

      expect(componentsIn(element, 'text-input')[0].nextElementSibling).toBe(menu)
      expect(button.dataset.controller).toBe('yo-common--button')
      expect(button.dataset.size).toBe('small')
      expect(button.textContent).toContain('Filter')
      expect(iconNameOf(button)).toBe('filter')
      expect(button.getAttribute('popovertarget')).toBe(list.id)
      expect(list.getAttribute('aria-labelledby')).toBe(button.id)
      expect(counterOf(button)).toBeNull()
    })

    test('the Filter button counts the tokens', async () => {
      const { element } = await mount(SearchFilterBarController, {
        values: LABELS,
        slots: { menu: MENU, tokens: [token('Failed'), token('/YoLeo/Papers')] }
      })

      expect(counterOf(filterButtonOf(element)).textContent).toBe('2')
    })

    test('renders one small removable Label per token in a list, in order, then "Clear filters"', async () => {
      const { element } = await mount(SearchFilterBarController, {
        values: LABELS,
        slots: { menu: MENU, tokens: [token('Failed'), token('/YoLeo/Papers')] }
      })
      const list = element.querySelector('ul')
      const tokens = tokensOf(element)
      const clear = clearButtonOf(element)

      expect([...list.children].map(item => item.localName)).toEqual(['li', 'li'])
      expect(tokens.map(label => label.parentElement.parentElement)).toEqual([list, list])
      expect(tokens.map(label => label.dataset.size)).toEqual(['small', 'small'])
      expect(tokens.map(label => label.querySelector('[role="tooltip"]').textContent))
        .toEqual(['Remove filter Failed', 'Remove filter /YoLeo/Papers'])
      expect(list.nextElementSibling).toBe(clear)
      expect(clear.dataset.variant).toBe('invisible')
      expect(clear.dataset.size).toBe('small')
    })

    test('without tokens, renders no tokens row', async () => {
      const { element } = await mount(SearchFilterBarController, { values: LABELS, slots: { menu: MENU } })

      expect(element.querySelector('ul')).toBeNull()
      expect(clearButtonOf(element)).toBeUndefined()
    })

    test('menu without filterLabel raises an ArgumentError', () => {
      const error = errorFrom(() => SearchFilterBarController.render({ values: { ...LABELS, filterLabel: '' }, slots: { menu: MENU } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--search-filter-bar')
    })

    test('tokens without clearLabel raise an ArgumentError', () => {
      const error = errorFrom(() => SearchFilterBarController.render({ values: { ...LABELS, clearLabel: '' }, slots: { tokens: [token('Failed')] } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--search-filter-bar')
    })

    test('without searchLabel raises an ArgumentError', () => {
      const error = errorFrom(() => SearchFilterBarController.render({ values: { query: 'quarterly' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--search-filter-bar')
    })
  })

  describe('#search', () => {
    test('typing in the search field runs the caller\'s method, which reads the query', async () => {
      const element = await mountFilters({ filters: [] })
      const input = searchFieldOf(element)

      input.value = 'quarterly'
      input.dispatchEvent(new window.Event('input', { bubbles: true }))

      expect(calls).toEqual([['search', 'quarterly']])
    })
  })

  describe('#requestClear', () => {
    test('"Clear filters" runs the caller\'s method once and moves focus to the Filter button', async () => {
      const element = await mountFilters({ filters: ['Failed', 'Cancelled'] })
      const clear = clearButtonOf(element)

      clear.focus()
      clear.click()
      await nextRender()

      expect(calls).toEqual([['clear']])
      expect(tokensOf(element)).toEqual([])
      expect(document.activeElement).toBe(filterButtonOf(element))
    })
  })

  describe('#keepFocus', () => {
    const removeWithFocus = async (element, index) => {
      const button = removeButtonOf(tokensOf(element)[index])
      button.focus()
      button.click()
      await nextRender()
    }
    const focusedToken = element => tokensOf(element).find(label => label.contains(document.activeElement))?.dataset.filter

    test('removing a token runs the caller\'s method for it', async () => {
      const element = await mountFilters({ filters: ['Failed', 'Cancelled'] })

      await removeWithFocus(element, 0)

      expect(calls).toEqual([['remove', 'Failed']])
      expect(tokensOf(element).map(label => label.dataset.filter)).toEqual(['Cancelled'])
    })

    test('removing a token moves focus to the next one', async () => {
      const element = await mountFilters({ filters: ['Failed', 'Cancelled', 'Today'] })

      await removeWithFocus(element, 1)

      expect(focusedToken(element)).toBe('Today')
      expect(document.activeElement).toBe(removeButtonOf(tokensOf(element)[1]))
    })

    test('removing the last token moves focus to the one before it', async () => {
      const element = await mountFilters({ filters: ['Failed', 'Cancelled', 'Today'] })

      await removeWithFocus(element, 2)

      expect(focusedToken(element)).toBe('Cancelled')
      expect(document.activeElement).toBe(removeButtonOf(tokensOf(element)[1]))
    })

    test('removing the only token moves focus to the Filter button', async () => {
      const element = await mountFilters({ filters: ['Failed'] })

      await removeWithFocus(element, 0)

      expect(element.querySelector('ul')).toBeNull()
      expect(document.activeElement).toBe(filterButtonOf(element))
    })

    test('without a menu, removing the only token moves focus to the search field', async () => {
      const element = await mountFilters({ filters: ['Failed'], withMenu: false })

      await removeWithFocus(element, 0)

      expect(document.activeElement).toBe(searchFieldOf(element))
    })

    test('removing a token whose button doesn\'t have focus leaves focus where it is', async () => {
      const element = await mountFilters({ filters: ['Failed', 'Cancelled'] })
      const input = searchFieldOf(element)

      input.focus()
      removeButtonOf(tokensOf(element)[1]).click()
      await nextRender()

      expect(calls).toEqual([['remove', 'Cancelled']])
      expect(document.activeElement).toBe(input)
    })
  })
})
