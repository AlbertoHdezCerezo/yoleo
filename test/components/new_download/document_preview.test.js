/**
 * @jest-environment jsdom
 */
import { DocumentPreviewController } from '../../../src/components/new_download/document_preview_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const TITLE = 'Attention Is All You Need'
const VALUES = { title: TITLE, facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org' }
const READING_LABEL = 'Reading the document…'
const DETAILS = {
  slots: {
    items: [
      { slots: { term: 'File', default: '1706.03762v7.pdf' } },
      { slots: { term: 'Author', default: 'Vaswani et al.' } }
    ]
  }
}
const THUMBNAIL_SIZES = [['small', 'xsmall'], ['medium', 'medium'], ['large', 'large']]

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentsOf = (element, name) => [...element.querySelectorAll(`[data-component="common--${name}"]`)]
const componentOf = (element, name) => componentsOf(element, name)[0]
const columnOf = element => element.children[1]

describe('DocumentPreview', () => {
  describe('.render', () => {
    test('renders the thumbnail, then the title, the facts joined with " · " and the site, in that order', async () => {
      const { element } = await mount(DocumentPreviewController, { values: VALUES })
      const [thumbnail, column] = element.children
      const [title, facts, site] = column.children

      expect(element.dataset).toMatchObject({ size: 'medium', reading: 'false' })
      expect(thumbnail.dataset).toMatchObject({ component: 'common--document-thumbnail', size: 'medium', loading: 'false' })
      expect(column.children).toHaveLength(3)
      expect(title.textContent).toBe(TITLE)
      expect(facts.textContent).toBe('PDF · 2.2 MB · 15 pages')
      expect(site.textContent).toBe('arxiv.org')
    })

    test.each(THUMBNAIL_SIZES)('size %s shows the %s thumbnail', async (size, thumbnailSize) => {
      const { element } = await mount(DocumentPreviewController, { size, values: VALUES })

      expect(element.dataset.size).toBe(size)
      expect(componentOf(element, 'document-thumbnail').dataset.size).toBe(thumbnailSize)
    })

    test('the title is clamped to two lines, with the whole title in its title attribute', async () => {
      const { element } = await mount(DocumentPreviewController, { values: VALUES })
      const title = columnOf(element).firstElementChild

      expect(title.classList).toContain('tw:line-clamp-2')
      expect(title.getAttribute('title')).toBe(TITLE)
    })

    test('the title\'s id is built from the preview\'s, so a form can be named by it', async () => {
      await mount(DocumentPreviewController, { id: 'preview', values: VALUES })

      expect(document.getElementById('preview-title').textContent).toBe(TITLE)
    })

    test('with a format, the thumbnail shows the format tile', async () => {
      const { element } = await mount(DocumentPreviewController, { values: { ...VALUES, format: 'EPUB' } })

      expect(componentOf(element, 'document-thumbnail').textContent.trim()).toBe('EPUB')
    })

    test('without facts or a site, only the title is shown', async () => {
      const { element } = await mount(DocumentPreviewController, { values: { title: TITLE } })

      expect(columnOf(element).children).toHaveLength(1)
    })

    test('the details are a small DescriptionList after the site, whatever size the caller passes', async () => {
      const { element } = await mount(DocumentPreviewController, {
        size: 'large',
        values: VALUES,
        slots: { details: { ...DETAILS, size: 'medium' } }
      })
      const details = columnOf(element).lastElementChild

      expect(columnOf(element).children).toHaveLength(4)
      expect(details.dataset).toMatchObject({ component: 'common--description-list', size: 'small' })
      expect([...details.querySelectorAll('dt')].map(term => term.textContent)).toEqual(['File', 'Author'])
    })

    test('reading renders the loading thumbnail, three skeleton lines and a status with the label, and no title', async () => {
      const { element } = await mount(DocumentPreviewController, { reading: true, values: { readingLabel: READING_LABEL } })
      const status = element.querySelector('[role="status"]')

      expect(element.dataset.reading).toBe('true')
      expect(componentOf(element, 'document-thumbnail').dataset.loading).toBe('true')
      expect(componentsOf(columnOf(element), 'skeleton')).toHaveLength(3)
      expect(componentOf(status, 'spinner')).toBeDefined()
      expect(status.textContent.trim()).toBe(READING_LABEL)
      expect(element.querySelector('[title]')).toBeNull()
    })

    test.each(THUMBNAIL_SIZES)('reading at size %s keeps the %s thumbnail', async (size, thumbnailSize) => {
      const { element } = await mount(DocumentPreviewController, { size, reading: true, values: { readingLabel: READING_LABEL } })

      expect(componentOf(element, 'document-thumbnail').dataset.size).toBe(thumbnailSize)
    })

    test.each([
      ['reading without a reading label', { reading: true }],
      ['reading with a blank reading label', { reading: true, values: { readingLabel: ' ' } }],
      ['read without a title', { values: { facts: VALUES.facts, site: VALUES.site } }]
    ])('%s raises an ArgumentError', (_, args) => {
      expect(errorFrom(() => DocumentPreviewController.render(args))).toBeInstanceOf(ArgumentError)
    })
  })
})
