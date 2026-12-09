import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import { SkeletonComponent } from '../../../lib/ui_framework/components/skeleton_component.js'
import { SpinnerComponent } from '../../../lib/ui_framework/components/spinner_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** The DocumentThumbnailComponent size each preview size shows (#203). */
const THUMBNAIL_SIZES = { small: 'xsmall', medium: 'medium', large: 'large' }

/** Between the facts, in place of the thin rules the boards draw (decision Q10). */
const FACTS_SEPARATOR = ' · '

// The column's gap per size, behind the preview's data-size (the column is its second child), each written out
// so two never apply together. The small preview's thumbnail is shorter than its lines, so there the reading
// lines sit closer, to be as tall as a one-line title, its facts and its site.
const COLUMN = 'tw:flex tw:min-w-0 tw:flex-1 tw:flex-col ' +
  'tw:[[data-size=small][data-reading=false]>&]:gap-2 tw:[[data-size=small][data-reading=true]>&]:gap-1 ' +
  'tw:[[data-size=medium]>&]:gap-2 tw:[[data-size=large]>&]:gap-2.5'

// The title's type per size (Wx05, Fn04, Mx04), behind the preview's data-size (the title is its grandchild).
const TITLE = 'tw:m-0 tw:font-content tw:font-semibold tw:text-ink tw:line-clamp-2 tw:wrap-break-word ' +
  'tw:[[data-size=small]>*>&]:text-sm ' +
  'tw:[[data-size=medium]>*>&]:text-base ' +
  'tw:[[data-size=large]>*>&]:text-[22px] tw:[[data-size=large]>*>&]:leading-7'

/** The SkeletonComponent variant and width of each reading line: the title's, the facts' and the site's. */
const READING_LINES = [['title', '80%'], ['text', '55%'], ['text', '35%']]

/**
 * What YoLeo read from the link, at the top of New download and the link
 * widget: the document's thumbnail, its title (up to two lines), its facts
 * ("PDF · 2.2 MB · 15 pages") and the site it comes from; in the Manager,
 * also a short list of details. Sizes, page counts and every word come
 * formatted from the caller.
 *
 * While YoLeo reads the link it shows a skeleton of the same row: the
 * thumbnail loading at the same size, three lines for the title, the facts
 * and the site, and a spinner with the reading label in a polite `status`.
 * The thumbnail is decoration; the title and facts are text, and the title
 * is not announced on its own when it arrives (the form's fields are next).
 *
 * The preview sets the details' size to small, replacing any the caller
 * passes.
 *
 * @example
 * // popup and side panel (Fn04)
 * DocumentPreview.render({
 *   values: { title: 'Attention Is All You Need', facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org' }
 * })
 *
 * @example
 * // Manager (Mx04): the details too
 * DocumentPreview.render({
 *   size: 'large',
 *   values: { title, facts, site },
 *   slots: { details: { slots: { items: [
 *     { slots: { term: 'File', default: '1706.03762v7.pdf' } },
 *     { slots: { term: 'Author', default: 'Vaswani et al.' } }
 *   ] } } }
 * })
 *
 * @example
 * // while reading (Fn03)
 * DocumentPreview.render({ reading: true, values: { readingLabel: 'Reading the document…' } })
 */
export class DocumentPreviewComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:min-w-0 tw:items-start')
    this.variants('size', { small: 'tw:gap-4', medium: 'tw:gap-4', large: 'tw:gap-6' }, { default: 'medium' })
    this.variants('reading', { false: '', true: '' }, { default: false })
    this.value('title', StimulusValueTypes.String, { default: '' })
    this.value('facts', StimulusValueTypes.Array, { default: [] })
    this.value('site', StimulusValueTypes.String, { default: '' })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.value('readingLabel', StimulusValueTypes.String, { default: '' })
    this.rendersOne('details', { component: DescriptionListComponent })
    this.validates('readingNeedsALabel', 'readNeedsATitle')
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether there are words to show and announce while reading
   */
  static readingNeedsALabel ({ reading, readingLabel }) {
    return !reading || readingLabel.trim() !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a read document has a title to show
   */
  static readNeedsATitle ({ reading, title }) {
    return reading || title.trim() !== ''
  }

  /**
   * The thumbnail and, next to it, the document's title, facts, site and
   * details, or, while reading, the skeleton lines and the reading status.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const thumbnail = DocumentThumbnailComponent.render({ size: THUMBNAIL_SIZES[this.size], loading: this.reading, values: { format: this.format } })
    const column = this.htmlTag('div', { classes: COLUMN })
    return html`${thumbnail}${column.render(this.reading ? readingLines(this) : documentLines(this))}`
  }
}

/**
 * The title, the facts joined with " · ", the site and the details.
 *
 * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} preview
 * @returns {import('lit-html').TemplateResult}
 */
function documentLines (preview) {
  // its id names the form the preview heads (DownloadForm)
  const title = preview.htmlTag('p', { id: `${preview.id}-title`, classes: TITLE, attributes: { title: preview.title } })
  const facts = preview.facts.length === 0
    ? nothing
    : TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', tabular: true, slots: { default: preview.facts.join(FACTS_SEPARATOR) } })
  const site = preview.site === ''
    ? nothing
    : TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', truncate: 'oneLine', slots: { default: preview.site } })
  const details = preview.slots.details.render({ size: 'small', classes: 'tw:pt-2' })
  return html`${title.render(preview.title)}${facts}${site}${details}`
}

/**
 * Three skeleton lines where the title, the facts and the site go, then a
 * spinner with the reading label, announced politely.
 *
 * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} preview
 * @returns {import('lit-html').TemplateResult}
 */
function readingLines (preview) {
  const status = preview.htmlTag('div', { attributes: { role: 'status' }, classes: 'tw:flex tw:items-center tw:gap-2 tw:text-ink-muted' })
  return html`
    ${READING_LINES.map(([variant, width]) => SkeletonComponent.render({ variant, values: { width } }))}
    ${status.render(html`${SpinnerComponent.render()}${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', slots: { default: preview.readingLabel } })}`)}`
}
