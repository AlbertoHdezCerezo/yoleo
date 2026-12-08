/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TopBarTabComponent } from '../../../../src/app/components/layout/top_bar_tab_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const DOWNLOADS = { values: { label: 'Downloads', icon: 'list' }, attributes: { href: '#downloads' } }
const CURRENT_CLASSES = ['tw:border-b-4', 'tw:border-ink', 'tw:text-ink']
const OTHER_CLASSES = ['tw:pb-1', 'tw:text-ink-muted']

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const iconNameOf = element => element.querySelector('[data-controller="yo-ui--icon"]').getAttribute('data-yo-ui--icon-name-value')
const counterOf = element => element.querySelector('[data-controller="yo-ui--counter"]')

// A view that switches sections with a press rather than a link.
const switched = []
class Sections extends BaseComponent {
  static {
    this.identifier = 'yo-test--sections'
  }

  static template () {
    return html`${TopBarTabComponent.render({ tag: 'button', values: DOWNLOADS.values, actions: { press: this.boundMethodToChildComponent('showDownloads') } })}`
  }

  showDownloads () {
    switched.push('downloads')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountAreas = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Sections.identifier, Sections)
  render(Sections.render(), container)
  await application.start()
  return container.querySelector('button')
}

afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  switched.length = 0
})

describe('TopBarTab', () => {
  describe('.render', () => {
    test('renders a link with its icon and label, muted and not current', async () => {
      const { element } = await mount(TopBarTabComponent, DOWNLOADS)

      expect(element.localName).toBe('a')
      expect(element.getAttribute('href')).toBe('#downloads')
      expect(iconNameOf(element)).toBe('list')
      expect(element.textContent.trim()).toBe('Downloads')
      expect(counterOf(element)).toBeNull()
      expect(element.getAttribute('aria-current')).toBeNull()
      expect([...element.classList]).toEqual(expect.arrayContaining(OTHER_CLASSES))
      CURRENT_CLASSES.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('with count above 0, renders a small primary Counter after the label, read with it', async () => {
      const { element } = await mount(TopBarTabComponent, { ...DOWNLOADS, values: { ...DOWNLOADS.values, count: 4 } })
      const counter = counterOf(element)

      expect(counter.textContent).toBe('4')
      expect(counter.dataset.size).toBe('small')
      expect(counter.dataset.variant).toBe('primary')
      expect(element.textContent.replace(/\s+/g, ' ').trim()).toBe('Downloads 4')
    })

    test('with count 0, renders no Counter', async () => {
      const { element } = await mount(TopBarTabComponent, { ...DOWNLOADS, values: { ...DOWNLOADS.values, count: 0 } })

      expect(counterOf(element)).toBeNull()
    })

    test('current sets aria-current="page" and the underline', async () => {
      const { element } = await mount(TopBarTabComponent, { ...DOWNLOADS, current: true })

      expect(element.getAttribute('aria-current')).toBe('page')
      expect(element.dataset.current).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(CURRENT_CLASSES))
      OTHER_CLASSES.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('as a button, renders a button of type button', async () => {
      const { element } = await mount(TopBarTabComponent, { tag: 'button', values: DOWNLOADS.values })

      expect(element.localName).toBe('button')
      expect(element.getAttribute('type')).toBe('button')
    })
  })

  describe('#press', () => {
    test('a press on a button tab runs the caller\'s method, also from a click on its icon', async () => {
      const element = await mountAreas()

      element.click()
      element.querySelector('svg').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))

      expect(switched).toEqual(['downloads', 'downloads'])
    })
  })

  describe('constructor', () => {
    test.each([
      ['without a label', { ...DOWNLOADS, values: { icon: 'list' } }],
      ['without an icon', { ...DOWNLOADS, values: { label: 'Downloads' } }],
      ['as a link without an href', { values: DOWNLOADS.values }]
    ])('%s, raises an ArgumentError naming the tab', (_, args) => {
      const error = errorFrom(() => TopBarTabComponent.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-layout--top-bar-tab')
    })
  })
})
