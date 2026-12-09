import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { SkeletonController } from './skeleton_controller.js'

// The sheet's look per size, behind the thumbnail's data-size (the sheet is its only child), each size written out:
// larger sizes get more padding and room between the lines, so the sheet still reads as a page.
const SHEET_SPACING = 'tw:[[data-size=xsmall]>&]:p-1 tw:[[data-size=xsmall]>&]:gap-0.5 ' +
  'tw:[[data-size=small]>&]:p-1.5 tw:[[data-size=small]>&]:gap-1 ' +
  'tw:[[data-size=medium]>&]:p-2 tw:[[data-size=medium]>&]:gap-1 ' +
  'tw:[[data-size=large]>&]:p-3 tw:[[data-size=large]>&]:gap-1.5'

// A text line of the sheet. The two smaller sizes show four lines, medium seven and large ten: the lines past a
// size's count are hidden behind the thumbnail's data-size (a line is its grandchild).
const TEXT_LINE = 'tw:h-0.5 tw:bg-line'
const FROM_MEDIUM = 'tw:[[data-size=xsmall]>*>&]:hidden tw:[[data-size=small]>*>&]:hidden'
const LARGE_ONLY = `${FROM_MEDIUM} tw:[[data-size=medium]>*>&]:hidden`

/**
 * A small picture of a document, in one of four fixed sizes, one per place
 * it is used: a paper-like sheet (a title bar, a subtitle and text lines),
 * or, when YoLeo has no preview, a tile with the file's format ("PDF",
 * "EPUB"), or, while the page is being read, a Skeleton of exactly the same
 * size, so nothing moves when the preview arrives.
 *
 * Always hidden from screen readers: the title and the format are said in
 * words next to it.
 *
 * @example
 * DocumentThumbnail.render({ size: 'small' })                                // a row's sheet
 * DocumentThumbnail.render({ size: 'small', values: { format: 'EPUB' } })    // a row with no preview: the format tile
 * DocumentThumbnail.render({ size: 'medium', loading: true })                // the New download preview, while it reads the page
 */
export class DocumentThumbnailController extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:block tw:shrink-0')
    this.variants('size', {
      xsmall: 'tw:w-10 tw:h-13',
      small: 'tw:w-14 tw:h-18.5',
      medium: 'tw:w-18 tw:h-24',
      large: 'tw:w-30 tw:h-40'
    }, { default: 'small' })
    // the Skeleton inside fills the thumbnail: the size stays the same
    this.variants('loading', { false: '', true: '' }, { default: false })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.aria({ hidden: true })
  }

  /**
   * The Skeleton while loading, else the format tile when there is a
   * format, else the sheet. Each fills the thumbnail.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    if (this.loading) return SkeletonController.render({ values: { width: '100%', height: '100%' } })
    if (this.format) {
      return html`<span class="tw:flex tw:size-full tw:items-center tw:justify-center tw:border tw:border-line tw:bg-sunk tw:font-ui tw:text-[11px] tw:font-semibold tw:tracking-[0.08em] tw:text-ink-muted">${this.format}</span>`
    }
    return html`
      <span class="tw:flex tw:size-full tw:flex-col tw:border tw:border-line tw:bg-surface ${SHEET_SPACING}">
        <span class="tw:h-1 tw:w-4/5 tw:bg-ink"></span>
        <span class="tw:h-0.5 tw:w-3/5 tw:bg-hint"></span>
        <span class="tw:mt-1 ${TEXT_LINE}"></span>
        <span class=${TEXT_LINE}></span>
        <span class=${TEXT_LINE}></span>
        <span class="${TEXT_LINE} ${FROM_MEDIUM}"></span>
        <span class="${TEXT_LINE} ${FROM_MEDIUM}"></span>
        <span class="${TEXT_LINE} ${FROM_MEDIUM}"></span>
        <span class="${TEXT_LINE} ${LARGE_ONLY}"></span>
        <span class="${TEXT_LINE} ${LARGE_ONLY}"></span>
        <span class="${TEXT_LINE} ${LARGE_ONLY}"></span>
        <span class="${TEXT_LINE} tw:w-2/3"></span>
      </span>`
  }
}
