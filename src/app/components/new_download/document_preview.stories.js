import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { DocumentPreviewComponent } from './document_preview_component.js'

export default { title: 'NewDownload/DocumentPreview', parameters: { layout: 'fullscreen' } }

const VALUES = { title: 'Attention Is All You Need', facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org' }
const LONG_TITLE = 'A field guide to the mosses and liverworts of the northern temperate forests, with keys to every genus'
const READING_LABEL = 'Reading the document…'
const DETAILS = {
  slots: {
    items: [
      { slots: { term: 'File', default: '1706.03762v7.pdf' } },
      { slots: { term: 'Author', default: 'Vaswani et al.' } }
    ]
  }
}

const read = (size, values = VALUES) => DocumentPreviewComponent.render({ size, values, slots: size === 'large' ? { details: DETAILS } : {} })
const reading = size => DocumentPreviewComponent.render({ size, reading: true, values: { readingLabel: READING_LABEL } })

/**
 * Content at a surface's width, never wider than a narrow canvas. Width
 * classes are passed written out in full, so Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

// Plain markup stands in for DownloadForm's fields (its ticket is not written yet), which sit under the preview.
const fields = () => html`
  <div class="tw:flex tw:flex-col tw:gap-2 tw:font-ui tw:text-sm tw:text-ink-muted">
    <p class="tw:m-0 tw:border-b tw:border-dashed tw:border-line tw:py-1.5">Name</p>
    <p class="tw:m-0 tw:border-b tw:border-dashed tw:border-line tw:py-1.5">Folder</p>
  </div>`

/**
 * A panel of the extension (Fn04): its frame, the preview and the form's fields under it, padded as the boards draw it.
 *
 * @param {string} width written-out width class
 * @param {string} padding written-out side padding class
 * @param {unknown} preview
 * @returns {import('lit-html').TemplateResult}
 */
const panel = (width, padding, preview) => box(width, html`
  <div class="tw:flex tw:flex-col tw:gap-6 tw:border tw:border-line tw:bg-page ${padding} tw:py-6">${preview}${fields()}</div>`)

// Mx04: the Manager's New download pane, the preview under the pane's eyebrow.
const managerPane = preview => box('tw:w-[720px]', html`
  <div class="tw:flex tw:flex-col tw:gap-7 tw:border tw:border-line tw:bg-page tw:px-10 tw:pt-6 tw:pb-8">
    ${EyebrowComponent.render({ slots: { default: 'Paste a link' } })}
    ${preview}
    ${fields()}
  </div>`)

// Wx05: plain markup stands in for the link widget's card (its ticket is not written yet), with the small preview inside.
const widgetCard = preview => box('tw:w-[360px]', html`
  <div class="tw:border tw:border-edge tw:bg-surface tw:font-ui tw:text-ink tw:shadow-hard">
    <div class="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-line tw:px-4 tw:py-2.5">
      <span class="tw:font-content tw:text-[13px] tw:font-semibold">YoLeo</span>
      <span class="tw:text-[11px] tw:text-ink-muted">Send to reMarkable</span>
    </div>
    <div class="tw:flex tw:flex-col tw:gap-4 tw:p-4">${preview}${fields()}</div>
  </div>`)

// Each size with its label, its surface's content width, and a width that fits one of the Overview's light and dark panels.
const SIZES = [
  ['small', 'Small · the widget, 40 × 52 thumbnail, 14px title', 'tw:w-[328px]', 'tw:w-[328px]'],
  ['medium', 'Medium · popup and side panel, 72 × 96 thumbnail, 16px title', 'tw:w-[416px]', 'tw:w-[360px]'],
  ['large', 'Large · the Manager, 120 × 160 thumbnail, 22px title, with details', 'tw:w-[640px]', 'tw:w-[400px]']
]

const overview = () => html`
  ${group('Read', column(...SIZES.map(([size, label, , width]) => example(label, box(width, read(size))))))}
  ${group('Reading', column(...SIZES.map(([size, label, , width]) => example(label, box(width, reading(size))))))}`

export const Overview = {
  render: () => showcase(section({
    title: 'DocumentPreview',
    description: 'What YoLeo read from the link, at the top of New download and the widget: the thumbnail, the title in up to two lines, ' +
      'the facts separated by " · " and the site, with a File and Author list in the Manager. While YoLeo reads the link, ' +
      'a skeleton of the same shape stands in, with a spinner and "Reading the document…".'
  }, appearances(overview)))
}

export const Playground = playground(DocumentPreviewComponent, {
  args: { ...VALUES, readingLabel: READING_LABEL },
  frame: component => box('tw:w-[416px]', component)
})

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'One size per surface, each at that surface\'s width: small in the link widget\'s card (Wx05), medium in the 480px popup ' +
      'and the 400px side panel (Fn04), large in the Manager\'s New download pane with the document\'s details (Mx04).'
  }, column(
    example('Widget card · 360px, small', widgetCard(read('small'))),
    example('Popup · 480px, medium', panel('tw:w-[480px]', 'tw:px-8', read('medium'))),
    example('Side panel · 400px, medium', panel('tw:w-[400px]', 'tw:px-6', read('medium'))),
    example('Manager pane · 720px, large', managerPane(read('large'))))),
  section({
    title: 'Long titles and no preview',
    description: 'A long title is cut after two lines with …, the whole title in its tooltip. With no picture of the first page, ' +
      'the thumbnail shows the format.'
  }, column(...SIZES.map(([size, label, width]) => example(label,
    box(width, read(size, { ...VALUES, title: LONG_TITLE, facts: ['EPUB', '4.8 MB'], format: 'EPUB' })))))),
  section({
    title: 'Only a title',
    description: 'When YoLeo learns neither the facts nor the site, the title stands alone next to the thumbnail.'
  }, examples(example('Medium · title only', box('tw:w-[416px]', read('medium', { title: VALUES.title }))))))
}

export const Reading = {
  render: () => showcase(section({
    title: 'Reading',
    description: 'While YoLeo reads the link (Fn03, Wx04): the thumbnail loading at the same size, three lines for the title, the facts ' +
      'and the site, and a spinner with the reading label, a polite status. Each size is next to the same size read, to compare the shapes.'
  }, ...SIZES.map(([size, label, width]) => group(label, examples(
    example('Reading', box(width, reading(size))),
    example('Read', box(width, read(size))))))))
}
