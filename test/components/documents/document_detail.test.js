/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { DocumentDetailController } from '../../../src/components/documents/document_detail_controller.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const icon = name => ({ values: { name } })

const detail = ({ surface, values = {}, slots = {} } = {}) => ({
  ...(surface && { surface }),
  values: { state: 'onYourRemarkable', format: 'PDF', ...values },
  slots: {
    title: 'Attention Is All You Need',
    state: 'On your reMarkable',
    buttons: [
      { slots: { default: 'Rename', leadingVisual: icon('pencil') } },
      { tag: 'a', attributes: { href: 'https://arxiv.org/pdf/1706.03762', target: '_blank' }, slots: { default: 'Source', leadingVisual: icon('external') } },
      { variant: 'invisible', slots: { default: 'Trash', leadingVisual: icon('trash') } }
    ],
    details: { slots: { items: [{ slots: { term: 'Folder', default: '/YoLeo' } }, { slots: { term: 'File', default: 'PDF · 2.2 MB · 15 pages' } }] } },
    ...slots
  }
})

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const thumbnailOf = element => element.querySelector('[data-component="common--document-thumbnail"]')
const stateLineOf = element => element.querySelector('[data-component="common--list-item-description"]')
const buttonsOf = element => [...element.querySelectorAll('[data-component="common--button"]')]

// The Documents view with a chosen document, as its ticket will have it: it hears Rename.
const heard = []
class Documents extends BaseComponent {
  static {
    this.identifier = 'yo-test--documents'
  }

  static template () {
    return DocumentDetailController.render(detail({
      slots: { buttons: [{ slots: { default: 'Rename', leadingVisual: icon('pencil') }, actions: { press: this.boundMethodToChildComponent('askToRename') } }] }
    }))
  }

  askToRename () {
    heard.push('ask to rename')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDocuments = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Documents.identifier, Documents)
  render(Documents.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-documents--document-detail"]')
}

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})

afterEach(() => {
  heard.length = 0
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})

describe('DocumentDetail', () => {
  describe('.render', () => {
    test('renders the thumbnail, the title as h2, the state line and the details, in that order', async () => {
      const { element } = await mount(DocumentDetailController, detail())
      const title = element.querySelector('h2')

      expect(thumbnailOf(element).getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('PDF')
      expect(thumbnailOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(title.textContent.trim()).toBe('Attention Is All You Need')
      expect(title.classList).toContain('tw:line-clamp-2')
      expect(title.nextElementSibling).toBe(stateLineOf(element))
      expect(stateLineOf(element).textContent.trim()).toBe('On your reMarkable')
      expect(element.lastElementChild.localName).toBe('dl')
    })

    test('says the state\'s facts after its word, when given', async () => {
      const { element } = await mount(DocumentDetailController, detail({ values: { state: 'nearing50Days' }, slots: { state: 'Nearing 50 days', stateFacts: '4 days left' } }))

      expect(stateLineOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Nearing 50 days · 4 days left')
    })

    test.each([
      ['onYourRemarkable', 'success', 'check'],
      ['nearing50Days', 'attention', 'alert'],
      ['gone', 'danger', 'no-access'],
      ['untraceable', 'muted', 'question']
    ])('a document %s has a %s state line led by the %s icon, as StateLabel says, which wraps', async (state, tone, name) => {
      const { element } = await mount(DocumentDetailController, detail({ values: { state } }))

      expect(stateLineOf(element).dataset.wrap).toBe('true')
      expect(stateLineOf(element).dataset.tone).toBe(tone)
      expect(stateLineOf(element).querySelector('svg').getAttribute('data-yo-common--icon-name-value')).toBe(name)
    })

    test.each([
      [undefined, 'popup', 'medium', 'xsmall'],
      ['sidePanel', 'sidePanel', 'medium', 'xsmall'],
      ['manager', 'manager', 'large', 'small']
    ])('on the %s surface, writes data-surface="%s" and draws a %s thumbnail and an %s title', async (surface, written, thumbnail, title) => {
      const { element } = await mount(DocumentDetailController, detail({ surface }))

      expect(element.dataset.surface).toBe(written)
      expect(thumbnailOf(element).dataset.size).toBe(thumbnail)
      expect(element.querySelector('h2').dataset.size).toBe(title)
    })

    test('renders the buttons small, in the caller\'s order and variants, Source a link', async () => {
      const { element } = await mount(DocumentDetailController, detail())

      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Rename', 'Source', 'Trash'])
      expect(buttonsOf(element).map(button => button.dataset.size)).toEqual(['small', 'small', 'small'])
      expect(buttonsOf(element).map(button => button.dataset.variant)).toEqual(['default', 'default', 'invisible'])
      expect(buttonsOf(element)[1].localName).toBe('a')
      expect(buttonsOf(element)[1].getAttribute('href')).toBe('https://arxiv.org/pdf/1706.03762')
    })

    test('a press runs the caller\'s method', async () => {
      const element = await mountDocuments()

      buttonsOf(element)[0].click()

      expect(heard).toEqual(['ask to rename'])
    })

    test('without buttons, draws no row for them', async () => {
      const { element } = await mount(DocumentDetailController, detail({ slots: { buttons: [] } }))

      expect(element.children).toHaveLength(2)
      expect(buttonsOf(element)).toHaveLength(0)
    })

    test('renders the details as a small DescriptionList', async () => {
      const { element } = await mount(DocumentDetailController, detail())
      const list = element.querySelector('dl')

      expect(list.dataset.size).toBe('small')
      expect([...list.querySelectorAll('dt')].map(term => term.textContent)).toEqual(['Folder', 'File'])
    })

    test('renders no history line: the heading, the buttons and the details only', async () => {
      const { element } = await mount(DocumentDetailController, detail())

      expect([...element.children].map(child => child.localName)).toEqual(['div', 'div', 'dl'])
      expect(element.querySelectorAll('p')).toHaveLength(0)
    })

    test('is refused when the state is not one of a document\'s', () => {
      expect(errorFrom(() => DocumentDetailController.render(detail({ values: { state: 'failed' } })))).toBeInstanceOf(ArgumentError)
    })

    test('is refused on a surface it does not know', () => {
      expect(errorFrom(() => DocumentDetailController.render(detail({ surface: 'widget' })))).toBeInstanceOf(ArgumentError)
    })

    test.each(['title', 'state', 'details'])('is refused without its %s', (name) => {
      const args = detail()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => DocumentDetailController.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })
  })
})
