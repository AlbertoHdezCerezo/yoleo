/**
 * @jest-environment jsdom
 */
import { DocumentThumbnailComponent } from '../../../../src/lib/ui_framework/components/document_thumbnail_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const SIZES = [
  ['xsmall', ['tw:w-10', 'tw:h-13']],
  ['small', ['tw:w-14', 'tw:h-18.5']],
  ['medium', ['tw:w-18', 'tw:h-24']],
  ['large', ['tw:w-30', 'tw:h-40']]
]
const DIMENSIONS = SIZES.flatMap(([, classes]) => classes)

const KINDS = [
  ['the sheet', {}],
  ['the format tile', { values: { format: 'PDF' } }],
  ['the loading skeleton', { loading: true }]
]
const NOT_LOADING = KINDS.filter(([, args]) => !args.loading)

// The sheet or the format tile: the thumbnail's only child.
const contentOf = element => element.querySelector(':scope > span')
const skeletonOf = element => element.querySelector('[data-component="ui--skeleton"]')

// A sheet's line is shown at a size unless it carries that size's hiding class.
const visibleLines = (element, size) => [...contentOf(element).children]
  .filter(line => !line.classList.contains(`tw:[[data-size=${size}]>*>&]:hidden`))

describe('DocumentThumbnail', () => {
  describe('.render', () => {
    test('renders a span in the small size, not loading, by default', async () => {
      const { element } = await mount(DocumentThumbnailComponent)

      expect(element.localName).toBe('span')
      expect(element.dataset.size).toBe('small')
      expect(element.dataset.loading).toBe('false')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:block', 'tw:shrink-0', 'tw:w-14', 'tw:h-18.5']))
    })

    test.each(SIZES)('the %s size writes its data attribute and only its own dimensions', async (size, classes) => {
      const { element } = await mount(DocumentThumbnailComponent, { size })

      expect(element.dataset.size).toBe(size)
      expect([...element.classList]).toEqual(expect.arrayContaining(classes))
      DIMENSIONS.filter(name => !classes.includes(name)).forEach(name => expect(element.classList).not.toContain(name))
    })

    test('sets its size through classes, never a style attribute', async () => {
      const { element } = await mount(DocumentThumbnailComponent, { size: 'large' })

      expect(element.hasAttribute('style')).toBe(false)
    })

    test('without a format, renders the sheet: a title bar, a subtitle and text lines, the last one shorter', async () => {
      const { element } = await mount(DocumentThumbnailComponent)
      const sheet = contentOf(element)
      const lines = [...sheet.children]

      expect([...sheet.classList]).toEqual(expect.arrayContaining(['tw:border', 'tw:border-line', 'tw:bg-surface', 'tw:size-full']))
      expect([...lines[0].classList]).toEqual(['tw:h-1', 'tw:w-4/5', 'tw:bg-ink'])
      expect([...lines[1].classList]).toEqual(['tw:h-0.5', 'tw:w-3/5', 'tw:bg-hint'])
      expect(lines.at(-1).classList).toContain('tw:w-2/3')
      expect(element.textContent.trim()).toBe('')
    })

    test.each([
      ['xsmall', 4],
      ['small', 4],
      ['medium', 7],
      ['large', 10]
    ])('the %s sheet shows %i text lines', async (size, count) => {
      const { element } = await mount(DocumentThumbnailComponent, { size })

      // the title bar and the subtitle, then the text lines
      expect(visibleLines(element, size)).toHaveLength(count + 2)
    })

    test('with a format, renders the tile with that text instead of the sheet', async () => {
      const { element } = await mount(DocumentThumbnailComponent, { values: { format: 'EPUB' } })
      const tile = contentOf(element)

      expect(tile.textContent).toBe('EPUB')
      expect(tile.children).toHaveLength(0)
      expect([...tile.classList]).toEqual(expect.arrayContaining(['tw:border', 'tw:border-line', 'tw:bg-sunk', 'tw:text-ink-muted', 'tw:size-full']))
    })

    test.each(NOT_LOADING)('loading renders a Skeleton filling the thumbnail instead of %s', async (_, args) => {
      const { element } = await mount(DocumentThumbnailComponent, { ...args, size: 'medium', loading: true })
      const skeleton = skeletonOf(element)

      expect(element.dataset.loading).toBe('true')
      expect(element.children).toHaveLength(1)
      expect(skeleton.style.width).toBe('100%')
      expect(skeleton.style.height).toBe('100%')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:w-18', 'tw:h-24']))
      expect(element.textContent.trim()).toBe('')
    })

    test.each(KINDS)('%s is hidden from screen readers', async (_, args) => {
      const { element } = await mount(DocumentThumbnailComponent, args)

      expect(element.getAttribute('aria-hidden')).toBe('true')
    })

    test('renders only as a span', () => {
      expect(() => DocumentThumbnailComponent.render({ tag: 'div' })).toThrow(ArgumentError)
    })
  })
})
