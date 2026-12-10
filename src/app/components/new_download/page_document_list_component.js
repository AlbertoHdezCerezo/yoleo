import { DocumentUrl } from '../../../lib/link_scraper/document_url.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'
import { CounterComponent } from '../../../lib/ui_framework/components/counter_component.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { SpinnerComponent } from '../../../lib/ui_framework/components/spinner_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { DownloadFormComponent } from './download_form_component.js'

/**
 * The collapsible heading is an invisible Button across the section: its medium size, border, nowrap, tight line,
 * outer focus ring and press nudge give way to the heading's padding (20px above and below) and a ring inside. The
 * span around its words is a row that grows, so the count goes to the far end, before the chevron.
 */
const HEADING_BUTTON = {
  [BUTTON_SIZES.medium]: false,
  'tw:border tw:whitespace-nowrap tw:leading-none tw:focus-visible:outline-offset-0': false,
  'tw:not-data-[inactive=true]:active:translate-x-0.5 tw:not-data-[inactive=true]:active:translate-y-0.5': false,
  'tw:gap-2 tw:px-8 tw:py-5 tw:text-left': true,
  'tw:[&>span]:flex tw:[&>span]:flex-1 tw:[&>span]:items-center tw:[&>span]:gap-2': true,
  'tw:focus-visible:outline-2 tw:focus-visible:-outline-offset-2': true
}

/**
 * The documents YoLeo found on the current tab, in New download: one
 * section with a heading ("On this page" and how many were found, with a
 * caption under it in the Manager), then one row per document (its title,
 * then "PDF · arxiv.org"), or, instead of the rows, one line saying why
 * there are none: still looking, none found, or the page can't be read.
 *
 * In the popup a row opens in place, holding the DownloadForm, and once a
 * document is open above the list the heading can be a button that shows
 * or hides the rows (`collapsible`). In the side panel and the Manager the
 * chosen row is marked `current`, and its form shows in the preview area.
 *
 * The list lays the rows out and opens and closes its own section. Which
 * documents there are, what they say and what picking one does are the
 * view's: it passes each row's title, its one description, `expanded`
 * (popup) or `current` (side panel, Manager) and its `open` action, and the
 * list completes them: interactive, expandable in the popup, the
 * description lined up with the title (no icon column: no row has an icon,
 * since every one is a document), and the trailing chevron (down on the open
 * row, none on the current one).
 * The open row is prominent with the ink bar, drops its description (the
 * form's preview says it) and holds the form, or, when nothing can be sent,
 * the view's `panel` (the checks alone, or why). `documentsFor()` builds the
 * rows from the link scraper's DocumentLinks.
 *
 * The section is named by its heading. The note is a `status` region, so
 * the wait and the answer after it are announced. Every word comes from
 * the caller (CU-1).
 *
 * @example
 * // found, in the popup, the first row open (Fn02)
 * NewDownload.PageDocumentList.render({
 *   status: 'found',
 *   values: { title: 'On this page' },
 *   slots: {
 *     documents: NewDownload.PageDocumentList.documentsFor(this.links, {
 *       expandedUrl: this.openUrl,
 *       open: this.boundMethodToChildComponent('openDocument')   // event.target.dataset.url
 *     }),
 *     form: { … DownloadFormComponent options, for the open row }
 *   }
 * })
 *
 * @example
 * // looking (Fn23)
 * NewDownload.PageDocumentList.render({
 *   status: 'looking',
 *   values: { title: 'On this page' },
 *   slots: { note: 'Looking for documents on this page…' }
 * })
 */
export class PageDocumentListComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    // no look of their own: they choose the parts
    this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })
    this.variants('status', { looking: '', found: '', none: '', unavailable: '' }, { default: 'looking' })
    this.variants('collapsible', { false: '', true: '' }, { default: false })
    // while collapsible: whether the rows show, set by the heading's button or by the caller
    this.value('expanded', StimulusValueTypes.Boolean, { default: false })
    this.value('title', StimulusValueTypes.String, { default: '' })
    this.value('caption', StimulusValueTypes.String, { default: '' })
    // ListItem options, completed by the template and handed to List, which takes options rather than rendered rows
    this.rendersMany('documents')
    this.rendersOne('form', { component: DownloadFormComponent })
    // what the open row holds instead of the form when nothing can be sent: the checks alone, or why (Fn11–Fn14)
    this.rendersOne('panel')
    this.rendersOne('note')
    this.rendersOne('noteIcon', { component: IconComponent })
    this.aria({ labelledby: ({ id }) => `${id}-heading` })

    this.validates('titleMustBeGiven', 'foundNeedsDocuments', 'otherStatusesNeedANote', 'onlyThePopupOpensRowsInPlace', 'formNeedsAnOpenRow',
      'formOrPanel')
  }

  /**
   * The rows for the link scraper's documents: each one's title is the
   * link's text, else the file name in its URL; its one description is the
   * format and the host ("PDF · arxiv.org"). The row whose URL is
   * `expandedUrl` is open (popup), the one whose URL is `currentUrl` is
   * current (side panel, Manager). Each row carries its URL as `data-url`,
   * for the view's `open` method to read from the event's target.
   *
   * @example
   * PageDocumentList.documentsFor(links, { currentUrl: this.chosenUrl, open: this.boundMethodToChildComponent('choose') })
   *
   * @param {Array<import('../../../lib/link_scraper/document_link.js').DocumentLink | import('../../../lib/link_scraper/document_link.js').DocumentLinkObject>} links
   *   DocumentLinks, or their plain copies from a message
   * @param {object} options
   * @param {string} [options.expandedUrl] the URL of the row open in place, in the popup
   * @param {string} [options.currentUrl] the URL of the chosen row, in the side panel and the Manager
   * @param {unknown} options.open the view's method for a row's `open` action
   * @returns {object[]} ListItem options, for the `documents` slot
   */
  static documentsFor (links, { expandedUrl, currentUrl, open }) {
    return links.map(({ url, format, text }) => {
      const address = new DocumentUrl(url)
      return {
        current: url === currentUrl,
        values: { expanded: url === expandedUrl },
        data: { url },
        slots: {
          default: text.trim() || address.fileName,
          descriptions: [{ slots: { default: `${format.toUpperCase()} · ${address.hostname}` } }]
        },
        actions: { open }
      }
    })
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether the heading has its words
   */
  static titleMustBeGiven ({ title }) {
    return title !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a list that found documents has their rows
   */
  static foundNeedsDocuments ({ status, slots }) {
    return status !== 'found' || slots.documents.length > 0
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a list without rows says why
   */
  static otherStatusesNeedANote ({ status, slots }) {
    return status === 'found' || slots.note.hasContent
  }

  /**
   * Only the popup's rows open in place, so only its heading folds them away and only it holds the form.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static onlyThePopupOpensRowsInPlace ({ surface, collapsible, slots }) {
    return surface === 'popup' || !(collapsible || slots.form.hasContent || slots.panel.hasContent)
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether the form, or the panel, has an open row to sit in
   */
  static formNeedsAnOpenRow ({ slots }) {
    return !(slots.form.hasContent || slots.panel.hasContent) || slots.documents.some(row => isOpen(row.render()))
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether the open row holds one thing: the form, or the panel
   */
  static formOrPanel ({ slots }) {
    return !(slots.form.hasContent && slots.panel.hasContent)
  }

  /**
   * The heading, then the rows or the note: in a box the collapsible
   * heading shows and hides.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const content = this.status === 'found' ? PageDocumentListComponent.rowsFor(this) : PageDocumentListComponent.noteFor(this)
    return html`
      ${PageDocumentListComponent.headerFor(this)}
      <div id="${this.id}-content" ?hidden=${this.collapsible && !this.expanded}>${content}</div>`
  }

  /**
   * The h2 with the title and the count, and the caption under it; while
   * collapsible, the h2 holds a button with them and the chevron.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} list
   * @returns {import('lit-html').TemplateResult}
   */
  static headerFor (list) {
    const count = PageDocumentListComponent.countOf(list)
    const counter = count === undefined ? nothing : CounterComponent.render({ classes: 'tw:ml-auto', values: { count } })
    const words = html`${EyebrowComponent.render({ slots: { default: list.title } })} ${counter}`
    const caption = list.caption
      ? TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', slots: { default: list.caption } })
      : nothing
    if (!list.collapsible) {
      return html`
        <div class="tw:px-8 tw:pt-6 tw:pb-3 tw:flex tw:flex-col tw:gap-1">
          <h2 id="${list.id}-heading" class="tw:m-0 tw:flex tw:items-center tw:gap-2">${words}</h2>
          ${caption}
        </div>`
    }
    const button = ButtonComponent.render({
      variant: 'invisible',
      block: true,
      alignContent: 'start',
      classes: HEADING_BUTTON,
      aria: { expanded: list.expanded, controls: `${list.id}-content` },
      slots: { default: words, trailingVisual: { classes: 'tw:text-ink-muted', values: { name: list.expanded ? 'chevron-down' : 'chevron-right' } } },
      actions: { press: list.boundMethodToChildComponent('toggle') }
    })
    return html`
      <h2 id="${list.id}-heading" class="tw:m-0">${button}</h2>
      ${caption === nothing ? nothing : html`<div class="tw:px-8 tw:pb-3">${caption}</div>`}`
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} list
   * @returns {number | undefined} the rows' count, 0 when none were found, none while looking or unable to look
   */
  static countOf (list) {
    if (list.status === 'found') return list.slots.documents.length
    if (list.status === 'none') return 0
    return undefined
  }

  /**
   * The rows in a List with a line above it, each completed: interactive,
   * with the description lined up with the title and the chevron; in the
   * popup expandable, the open one prominent and current (its ink bar),
   * without its description and holding the form; elsewhere the current one
   * without a chevron.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} list
   * @returns {import('lit-html').TemplateResult}
   */
  static rowsFor (list) {
    const popup = list.surface === 'popup'
    const form = list.slots.form.hasContent ? list.slots.form.render({ surface: 'popup' }) : list.slots.panel.render()
    // each row is a ListItem's options, which the list completes
    const items = list.slots.documents.map(document => document.render()).map(row => {
      const open = popup && isOpen(row)
      const current = popup ? open : Boolean(row.current)
      const chevron = open ? 'chevron-down' : 'chevron-right'
      return {
        ...row,
        prominent: open || Boolean(row.prominent),
        current,
        values: { ...row.values, interactive: true, expandable: popup },
        slots: {
          ...row.slots,
          trailingVisual: current && !popup ? undefined : { values: { name: chevron } },
          descriptions: open ? [] : row.slots?.descriptions?.map(description => ({ iconColumn: false, ...description })),
          panel: open ? form : undefined
        }
      }
    })
    return ListComponent.render({ id: `${list.id}-documents`, classes: 'tw:border-t tw:border-line', slots: { items } })
  }

  /**
   * The line that says why there are no rows, a status region: the Spinner
   * while looking, else the caller's icon, then the words.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} list
   * @returns {import('lit-html').TemplateResult}
   */
  static noteFor (list) {
    const visual = list.status === 'looking'
      ? SpinnerComponent.render({ classes: 'tw:mt-0.5' })
      : list.slots.noteIcon.render({ classes: 'tw:mt-0.5' })
    return html`
      <div role="status" class="tw:px-8 tw:pb-6 tw:flex tw:items-start tw:gap-3 tw:text-ink-muted">
        ${visual}${TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', classes: 'tw:flex-1', slots: { default: list.slots.note.render() } })}
      </div>`
  }

  /** The heading's button was pressed: the rows show or hide. */
  toggle () {
    this.expandedValue = !this.expandedValue
  }
}

/**
 * @param {object} row ListItem options
 * @returns {boolean} whether the caller opened the row in place
 */
function isOpen (row) {
  return Boolean(row.values?.expanded)
}
