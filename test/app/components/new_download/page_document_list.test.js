/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html } from 'lit-html'
import { PageDocumentListComponent } from '../../../../src/app/components/new_download/page_document_list_component.js'
import { DocumentLink } from '../../../../src/lib/link_scraper/document_link.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import * as Components from '../../../../src/app/components/index.js'
import { mount } from '../../../support/components.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'

const TITLE = 'On this page'
const LOOKING = 'Looking for documents on this page…'
const NONE = 'No links to PDF or EPUB files on this page.'
const UNAVAILABLE = 'Browsers don’t let extensions look at this kind of page. Paste a link instead.'

const row = (title, { expanded = false, current = false } = {}) => ({
  current,
  values: { expanded },
  slots: { default: title, descriptions: [{ slots: { default: 'PDF · arxiv.org' } }] }
})

const DOCUMENTS = [row('Attention Is All You Need'), row('Supplementary material'), row('Slides from the talk')]

const FORM = {
  slots: {
    preview: { values: { title: 'Attention Is All You Need', facts: ['PDF', '2.2 MB'], site: 'arxiv.org' } },
    name: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: 'Attention Is All You Need' } } } },
    folder: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Folder', textInput: { values: { value: '/YoLeo' } } } },
    submit: { slots: { default: 'Download to reMarkable' } }
  }
}

// what a view puts in the open row when nothing can be sent: here, the checks alone
const PANEL = html`<p id="panel-fixture">Couldn’t read the document</p>`

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const words = element => element.textContent.replace(/\s+/g, ' ').trim()
const headingOf = element => element.querySelector('h2')
const counterOf = element => headingOf(element).querySelector('[data-component="ui--counter"]')
const rowsOf = element => [...element.querySelectorAll('[data-component="ui--list-item"]')]
const statusOf = element => element.querySelector('[role="status"]')
const iconName = icon => icon.getAttribute('data-yo-ui--icon-name-value')
// the row's leading and trailing visuals, around its main column
const visualsOf = item => [...item.querySelectorAll(':scope > div > span > svg')].map(iconName)
const titleButtonOf = item => document.getElementById(`${item.id}-title`).closest('button')

describe('PageDocumentList', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    // the rules raise before anything is mounted, so the components need their identifiers first
    register(new Application(), Components)
  })

  describe('constructor', () => {
    test('refuses a list without a title', () => {
      expect(errorFrom(() => PageDocumentListComponent.render({ status: 'found', slots: { documents: DOCUMENTS } }))).toBeInstanceOf(ArgumentError)
    })

    test('foundNeedsDocuments: refuses found without rows', () => {
      expect(errorFrom(() => PageDocumentListComponent.render({ status: 'found', values: { title: TITLE } }))).toBeInstanceOf(ArgumentError)
    })

    test.each(['looking', 'none', 'unavailable'])('otherStatusesNeedANote: refuses %s without a note', status => {
      expect(errorFrom(() => PageDocumentListComponent.render({ status, values: { title: TITLE } }))).toBeInstanceOf(ArgumentError)
    })

    test.each(['sidePanel', 'manager'])('onlyThePopupOpensRowsInPlace: refuses a collapsible heading or a form in the %s', surface => {
      expect(errorFrom(() => PageDocumentListComponent.render({
        surface, collapsible: true, status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS }
      }))).toBeInstanceOf(ArgumentError)
      expect(errorFrom(() => PageDocumentListComponent.render({
        surface, status: 'found', values: { title: TITLE }, slots: { documents: [row('Attention Is All You Need', { expanded: true })], form: FORM }
      }))).toBeInstanceOf(ArgumentError)
    })

    test('formNeedsAnOpenRow: refuses a form with no open row', () => {
      expect(errorFrom(() => PageDocumentListComponent.render({
        status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS, form: FORM }
      }))).toBeInstanceOf(ArgumentError)
    })

    test('formNeedsAnOpenRow: refuses a panel with no open row', () => {
      expect(errorFrom(() => PageDocumentListComponent.render({
        status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS, panel: PANEL }
      }))).toBeInstanceOf(ArgumentError)
    })

    test('formOrPanel: refuses a form and a panel together', () => {
      expect(errorFrom(() => PageDocumentListComponent.render({
        status: 'found', values: { title: TITLE }, slots: { documents: [row('Attention Is All You Need', { expanded: true })], form: FORM, panel: PANEL }
      }))).toBeInstanceOf(ArgumentError)
    })

    test.each(['sidePanel', 'manager'])('onlyThePopupOpensRowsInPlace: refuses a panel in the %s', surface => {
      expect(errorFrom(() => PageDocumentListComponent.render({
        surface, status: 'found', values: { title: TITLE }, slots: { documents: [row('Attention Is All You Need', { expanded: true })], panel: PANEL }
      }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders a section named by its h2 heading', async () => {
      const { element } = await mount(PageDocumentListComponent, { status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })

      expect(element.localName).toBe('section')
      expect(element.getAttribute('aria-labelledby')).toBe(headingOf(element).id)
      expect(words(headingOf(element))).toBe(`${TITLE} 3`)
    })

    test('looking: shows a Spinner and the note in a status region, and no number', async () => {
      const { element } = await mount(PageDocumentListComponent, { status: 'looking', values: { title: TITLE }, slots: { note: LOOKING } })

      expect(statusOf(element).querySelector('[data-component="ui--spinner"]')).not.toBeNull()
      expect(words(statusOf(element))).toBe(LOOKING)
      expect(counterOf(element)).toBeNull()
      expect(rowsOf(element)).toHaveLength(0)
    })

    test('found: shows the rows and their number', async () => {
      const { element } = await mount(PageDocumentListComponent, { status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })

      expect(rowsOf(element).map(item => words(item))).toEqual([
        'Attention Is All You Need PDF · arxiv.org',
        'Supplementary material PDF · arxiv.org',
        'Slides from the talk PDF · arxiv.org'
      ])
      expect(words(counterOf(element))).toBe('3')
      expect(statusOf(element)).toBeNull()
    })

    test('none: shows the note with its icon, and 0', async () => {
      const { element } = await mount(PageDocumentListComponent, {
        status: 'none',
        values: { title: TITLE },
        slots: { noteIcon: { values: { name: 'info' } }, note: NONE }
      })

      expect(words(statusOf(element))).toBe(NONE)
      expect(statusOf(element).querySelector('[data-component="ui--icon"]')).not.toBeNull()
      expect(statusOf(element).querySelector('[data-component="ui--spinner"]')).toBeNull()
      expect(words(counterOf(element))).toBe('0')
    })

    test('unavailable: shows the note and no number', async () => {
      const { element } = await mount(PageDocumentListComponent, {
        status: 'unavailable',
        values: { title: TITLE },
        slots: { noteIcon: { values: { name: 'no-access' } }, note: UNAVAILABLE }
      })

      expect(words(statusOf(element))).toBe(UNAVAILABLE)
      expect(counterOf(element)).toBeNull()
    })

    test('completes every row: interactive, with no leading icon and its description lined up with its title', async () => {
      const { element } = await mount(PageDocumentListComponent, { status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })

      rowsOf(element).forEach(item => {
        expect(titleButtonOf(item)).not.toBeNull()
        expect(visualsOf(item)).toEqual(['chevron-right'])
        expect(item.querySelector('[data-component="ui--list-item-description"]').dataset.iconColumn).toBe('false')
      })
    })

    describe('in the popup', () => {
      const popup = documents => mount(PageDocumentListComponent, {
        status: 'found',
        values: { title: TITLE },
        slots: { documents, form: FORM }
      })

      test('rows are expandable, and the open row holds the form and no description', async () => {
        const { element } = await popup([row('Attention Is All You Need', { expanded: true }), row('Supplementary material')])
        const [open, closed] = rowsOf(element)

        expect(titleButtonOf(open).getAttribute('aria-expanded')).toBe('true')
        expect(titleButtonOf(closed).getAttribute('aria-expanded')).toBe('false')
        expect(open.querySelector('form[data-component="new-download--download-form"]')).not.toBeNull()
        expect(open.querySelector('[data-component="ui--list-item-description"]')).toBeNull()
        expect(closed.querySelector('form')).toBeNull()
        expect(closed.querySelector('[data-component="ui--list-item-description"]')).not.toBeNull()
      })

      test('the open row is prominent with the ink bar, and its form is the popup’s', async () => {
        const { element } = await popup([row('Attention Is All You Need', { expanded: true }), row('Supplementary material')])
        const [open, closed] = rowsOf(element)

        expect(open.dataset.prominent).toBe('true')
        expect(open.dataset.current).toBe('true')
        expect(closed.dataset.prominent).toBe('false')
        expect(open.querySelector('form').dataset.surface).toBe('popup')
      })

      test('the open row holds the panel instead of a form', async () => {
        const { element } = await mount(PageDocumentListComponent, {
          status: 'found',
          values: { title: TITLE },
          slots: { documents: [row('Attention Is All You Need', { expanded: true }), row('Supplementary material')], panel: PANEL }
        })
        const [open, closed] = rowsOf(element)

        expect(open.querySelector('#panel-fixture')).not.toBeNull()
        expect(open.querySelector('form')).toBeNull()
        expect(closed.querySelector('#panel-fixture')).toBeNull()
      })

      test('the open row points chevron down, the others right', async () => {
        const { element } = await popup([row('Attention Is All You Need', { expanded: true }), row('Supplementary material')])
        const [open, closed] = rowsOf(element)
        expect(visualsOf(open)).toEqual(['chevron-down'])
        expect(visualsOf(closed)).toEqual(['chevron-right'])
      })
    })

    describe.each(['sidePanel', 'manager'])('in the %s', surface => {
      test('rows are not expandable, and the current row says so and has no trailing chevron', async () => {
        const { element } = await mount(PageDocumentListComponent, {
          surface,
          status: 'found',
          values: { title: TITLE },
          slots: { documents: [row('Attention Is All You Need', { current: true }), row('Supplementary material')] }
        })
        const [current, other] = rowsOf(element)
        expect(current.getAttribute('aria-current')).toBe('true')
        expect(other.hasAttribute('aria-current')).toBe(false)
        expect(titleButtonOf(current).hasAttribute('aria-expanded')).toBe(false)
        expect(visualsOf(current)).toEqual([])
        expect(visualsOf(other)).toEqual(['chevron-right'])
      })
    })

    describe('collapsible', () => {
      const collapsible = () => mount(PageDocumentListComponent, { collapsible: true, status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })

      test('renders the heading as a button inside the h2, pointing at the rows, which start hidden', async () => {
        const { element } = await collapsible()
        const button = headingOf(element).querySelector('button')
        const content = document.getElementById(button.getAttribute('aria-controls'))

        expect(words(button)).toBe(`${TITLE} 3`)
        expect(button.getAttribute('aria-expanded')).toBe('false')
        expect(content.contains(rowsOf(element)[0])).toBe(true)
        expect(content.hidden).toBe(true)
      })

      test('a list that is not collapsible shows its rows, with a plain heading', async () => {
        const { element } = await mount(PageDocumentListComponent, { status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })

        expect(headingOf(element).querySelector('button')).toBeNull()
        expect(document.getElementById(`${element.id}-content`).hidden).toBe(false)
      })
    })

    test('renders the caption under the heading', async () => {
      const { element } = await mount(PageDocumentListComponent, {
        surface: 'manager',
        status: 'found',
        values: { title: 'On arxiv.org', caption: 'The tab you came from' },
        slots: { documents: DOCUMENTS }
      })

      expect(headingOf(element).nextElementSibling.textContent.trim()).toBe('The tab you came from')
    })
  })

  describe('#toggle', () => {
    test('pressing the button shows the rows, and pressing it again hides them', async () => {
      const { element, component } = await mount(PageDocumentListComponent, { collapsible: true, status: 'found', values: { title: TITLE }, slots: { documents: DOCUMENTS } })
      const button = () => headingOf(element).querySelector('button')
      const content = () => document.getElementById(button().getAttribute('aria-controls'))

      button().click()
      await Promise.resolve()
      expect(component.expandedValue).toBe(true)
      expect(button().getAttribute('aria-expanded')).toBe('true')
      expect(content().hidden).toBe(false)

      button().click()
      await Promise.resolve()
      expect(button().getAttribute('aria-expanded')).toBe('false')
      expect(content().hidden).toBe(true)
    })
  })

  describe('.documentsFor', () => {
    // what a view's boundMethodToChildComponent('openDocument') gives
    const open = { identifier: 'yo-test--new-download', method: 'openDocument' }

    test('builds a row per link: its text, then the format and the host', () => {
      const rows = PageDocumentListComponent.documentsFor([
        new DocumentLink({ url: 'https://arxiv.org/pdf/1706.03762', format: 'pdf', text: 'Attention Is All You Need' }),
        new DocumentLink({ url: 'https://www.example.com/books/novel.epub', format: 'epub', text: 'A novel' })
      ], { open })

      expect(rows.map(({ slots }) => [slots.default, slots.descriptions[0].slots.default])).toEqual([
        ['Attention Is All You Need', 'PDF · arxiv.org'],
        ['A novel', 'EPUB · www.example.com']
      ])
      expect(rows.map(({ data, actions }) => [data.url, actions.open])).toEqual([
        ['https://arxiv.org/pdf/1706.03762', open],
        ['https://www.example.com/books/novel.epub', open]
      ])
    })

    test('falls back to the file name in the URL when the text is blank', () => {
      const rows = PageDocumentListComponent.documentsFor([
        { url: 'https://arxiv.org/papers/Attention%20paper.pdf', format: 'pdf', text: '  ' }
      ], { open })

      expect(rows[0].slots.default).toBe('Attention paper.pdf')
    })

    test('marks the row open in place by expandedUrl, and the current one by currentUrl', () => {
      const links = [
        { url: 'https://arxiv.org/a.pdf', format: 'pdf', text: 'A' },
        { url: 'https://arxiv.org/b.pdf', format: 'pdf', text: 'B' }
      ]

      expect(PageDocumentListComponent.documentsFor(links, { expandedUrl: 'https://arxiv.org/b.pdf', open })
        .map(({ values, current }) => [values.expanded, current])).toEqual([[false, false], [true, false]])
      expect(PageDocumentListComponent.documentsFor(links, { currentUrl: 'https://arxiv.org/a.pdf', open })
        .map(({ values, current }) => [values.expanded, current])).toEqual([[false, true], [false, false]])
    })

    test('its rows render in the list', async () => {
      const documents = PageDocumentListComponent.documentsFor([
        new DocumentLink({ url: 'https://arxiv.org/pdf/1706.03762', format: 'pdf', text: 'Attention Is All You Need' }).toObject()
      ], { open })
      const { element } = await mount(PageDocumentListComponent, { surface: 'sidePanel', status: 'found', values: { title: TITLE }, slots: { documents } })

      expect(words(rowsOf(element)[0])).toBe('Attention Is All You Need PDF · arxiv.org')
      expect(rowsOf(element)[0].dataset.url).toBe('https://arxiv.org/pdf/1706.03762')
    })
  })
})
