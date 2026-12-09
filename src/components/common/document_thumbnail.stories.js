import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html, nothing } from '../../lib/ui_framework/index.js'
import { DocumentThumbnailController } from './document_thumbnail_controller.js'
import { HeadingController } from './heading_controller.js'
import { ListController } from './list_controller.js'
import { SkeletonController } from './skeleton_controller.js'
import { SpinnerController } from './spinner_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/DocumentThumbnail', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for what places the thumbnail: the New download preview is DocumentPreview (#212),
// and the details header belongs to the details views, which have no ticket yet.

const SIZES = [
  ['xsmall', 'Extra small · 40 × 52', 'the linked download card, the widget card'],
  ['small', 'Small · 56 × 74, the default', 'every row, the side panel\'s "Now"'],
  ['medium', 'Medium · 72 × 96', 'details and the New download preview, popup and side panel'],
  ['large', 'Large · 120 × 160', 'details and the New download preview, Manager']
]

const KINDS = [
  ['Sheet', {}],
  ['Format tile · PDF', { values: { format: 'PDF' } }],
  ['Format tile · EPUB', { values: { format: 'EPUB' } }],
  ['Loading', { loading: true }]
]

const TITLE = 'Attention Is All You Need'

/** One kind in the four sizes, each labelled with its size. */
const inEverySize = args => examples(...SIZES.map(([size, label]) => example(label, DocumentThumbnailController.render({ ...args, size }))))

const facts = text => TextController.render({ font: 'ui', size: 'small', tone: 'muted', tabular: true, slots: { default: text } })

/** Two rows of the Downloads list, as on Op01: a sheet, and an EPUB with no preview. */
const rows = label => html`
  <div class="tw:w-72 tw:max-w-full tw:border-t tw:border-line">
    ${ListController.render({
      aria: { label },
      slots: {
        items: [
          { slots: { default: TITLE, thumbnail: DocumentThumbnailController.render(), descriptions: [{ slots: { default: 'PDF · 2.1 MB · /YoLeo/Papers' } }] } },
          { slots: { default: 'A field guide to mosses', thumbnail: DocumentThumbnailController.render({ values: { format: 'EPUB' } }), descriptions: [{ slots: { default: 'EPUB · 4.8 MB · /YoLeo/Books' } }] } }
        ]
      }
    })}
  </div>`

/** The top of a details pane, as on Os01 (medium, side panel) and Om01 (large, Manager). */
const detailsHeader = size => html`
  <div class="tw:flex tw:w-72 tw:max-w-full tw:items-start tw:gap-4 tw:border tw:border-line tw:bg-surface tw:p-4">
    ${DocumentThumbnailController.render({ size })}
    <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1">
      ${HeadingController.render({ tag: 'h3', size: 'xsmall', slots: { default: TITLE } })}
      ${facts('PDF · 2.1 MB · 15 pages')}
    </div>
  </div>`

/** The New download preview while it reads the page (Fn03), then once it has read it (Fn04). */
const newDownloadPreview = reading => html`
  <div class="tw:flex tw:w-72 tw:max-w-full tw:flex-col tw:gap-3 tw:border tw:border-line tw:bg-surface tw:p-3">
    <div class="tw:flex tw:gap-3">
      ${DocumentThumbnailController.render({ size: 'medium', loading: reading })}
      <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5 tw:pt-1">
        ${reading
          ? html`${SkeletonController.render({ variant: 'title', values: { width: '80%' } })}${SkeletonController.render({ variant: 'text', values: { width: '55%' } })}`
          : html`${HeadingController.render({ tag: 'h3', size: 'xsmall', slots: { default: TITLE } })}${facts('PDF · 2.1 MB · arxiv.org')}`}
      </div>
    </div>
    ${reading ? html`<p class="tw:m-0 tw:inline-flex tw:items-center tw:gap-2 tw:text-sm">${SpinnerController.render()}<span>Reading the page…</span></p>` : nothing}
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'DocumentThumbnail',
    description: 'A small picture of a document: a paper-like sheet, a tile with the format when YoLeo has no ' +
      'preview, or a skeleton of the same size while the page is read. Four fixed sizes, one per place.'
  }, appearances(() => html`
    ${group('Sheet', inEverySize({}))}
    ${group('Format tile', inEverySize({ values: { format: 'PDF' } }))}
    ${group('Loading', inEverySize({ loading: true }))}`)))
}

export const Playground = playground(DocumentThumbnailController)

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'One size per place it is used, so the same slot always shows the same size on a surface.'
  }, appearances(() => examples(...SIZES.map(([size, label, where]) => example(`${label} · ${where}`, DocumentThumbnailController.render({ size })))))))
}

export const Kinds = {
  render: () => showcase(section({
    title: 'Kinds',
    description: 'The sheet by default; the format tile when YoLeo has no preview; the skeleton while it reads ' +
      'the page, which blinks three times and rests. Every kind is hidden from screen readers.'
  }, appearances(() => examples(...KINDS.map(([label, args]) => example(label, DocumentThumbnailController.render(args)))))))
}

export const InUse = {
  render: () => showcase(
    section({
      title: 'In a row',
      description: 'Small, in a ListItem\'s thumbnail slot, as on Op01: the row\'s title and its line of facts say ' +
        'in words what the thumbnail shows.'
    }, appearances(appearance => rows(`Downloads, ${appearance}`))),
    section({
      title: 'In a details header',
      description: 'Medium in the popup and the side panel (Os01), large in the Manager (Om01).'
    }, appearances(() => column(
      example('Medium · side panel', detailsHeader('medium')),
      example('Large · Manager', detailsHeader('large'))))),
    section({
      title: 'In the New download preview',
      description: 'Medium: the skeleton while the page is read (Fn03), then the sheet at exactly the same size (Fn04), so nothing moves.'
    }, appearances(() => column(
      example('Reading the page', newDownloadPreview(true)),
      example('Read', newDownloadPreview(false))))))
}
