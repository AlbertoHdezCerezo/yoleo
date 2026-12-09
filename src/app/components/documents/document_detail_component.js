import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { ListItemDescriptionComponent } from '../../../lib/ui_framework/components/list_item_description_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'

/** The DocumentThumbnailComponent size each surface shows, as its scale says (#203). */
const THUMBNAIL_SIZES = { popup: 'medium', sidePanel: 'medium', manager: 'large' }

/** The title's HeadingComponent size on each surface: the boards' 17px and 22px, in the library's sizes. */
const TITLE_SIZES = { popup: 'xsmall', sidePanel: 'xsmall', manager: 'small' }

/**
 * Everything about one document on the reMarkable, the one details
 * pattern of every surface (Q5): the Manager's detail pane, the side
 * panel's pinned "Selected" area and the popup's drill-in. Top to bottom:
 * the heading (a DocumentThumbnail, then the title, cut after two lines,
 * and the state line from StateLabel, its icon and word in the state's
 * tone), the caller's buttons in a wrapping row, then a DescriptionList.
 * It draws no history: that is designed later (Q5).
 *
 * The surface sets the thumbnail's and the title's sizes; the pane sets
 * every button and the details small. Every word and every button comes
 * from the caller, translated and formatted, until a Document model
 * exists. The title is an `h2`, under the area header's `h1`; the
 * thumbnail is hidden from screen readers, so the format goes in the
 * details.
 *
 * @example
 * Documents.DocumentDetail.render({
 *   surface: 'manager',
 *   values: { state: 'onYourRemarkable', format: '' },
 *   slots: {
 *     title: 'Attention Is All You Need',
 *     state: 'On your reMarkable',
 *     buttons: [
 *       { slots: { default: 'Rename', leadingVisual: { values: { name: 'pencil' } } }, actions: { press: this.boundMethodToChildComponent('askToRename') } },
 *       { slots: { default: 'Move', leadingVisual: { values: { name: 'folder-move' } } }, actions: { press: this.boundMethodToChildComponent('askToMove') } },
 *       { tag: 'a', attributes: { href: sourceUrl, target: '_blank' }, slots: { default: 'Source', leadingVisual: { values: { name: 'external' } } } },
 *       { variant: 'invisible', slots: { default: 'Trash', leadingVisual: { values: { name: 'trash' } } }, actions: { press: this.boundMethodToChildComponent('moveToTrash') } }
 *     ],
 *     details: {
 *       slots: {
 *         items: [
 *           { slots: { term: 'Folder', default: '/YoLeo' } },
 *           { slots: { term: 'File', default: 'PDF · 2.2 MB · 15 pages' } },
 *           { slots: { term: 'Sent', default: 'Today' } },
 *           { truncate: true, slots: { term: 'Source', default: 'arxiv.org/pdf/1706.03762' } }
 *         ]
 *       }
 *     }
 *   }
 * })
 */
export class DocumentDetailComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-5 tw:min-w-0 tw:text-ink')
    // Its look is the thumbnail's and the title's sizes, which the template passes them.
    this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })
    this.value('state', StimulusValueTypes.String, { default: 'onYourRemarkable', in: StateLabel.documentStates })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.rendersOne('title', { required: true })
    // the state's word, then the facts after it, if any
    this.rendersOne('state', { required: true })
    this.rendersOne('stateFacts')
    this.rendersMany('buttons', { component: ButtonComponent })
    this.rendersOne('details', { component: DescriptionListComponent, required: true })
  }

  /**
   * The heading, the buttons, then the details.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${DocumentDetailComponent.headingFor(this)}
      ${DocumentDetailComponent.buttonsFor(this)}
      ${this.slots.details.render({ size: 'small' })}`
  }

  /**
   * The thumbnail, then the title and the state line.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static headingFor (detail) {
    const { title, state, stateFacts } = detail.slots
    return html`
      <div class="tw:flex tw:gap-4">
        ${DocumentThumbnailComponent.render({ size: THUMBNAIL_SIZES[detail.surface], values: { format: detail.format } })}
        <div class="tw:flex tw:flex-col tw:gap-1.5 tw:min-w-0">
          ${HeadingComponent.render({ tag: 'h2', size: TITLE_SIZES[detail.surface], classes: 'tw:line-clamp-2 tw:wrap-break-word', slots: { default: title.render() } })}
          ${ListItemDescriptionComponent.render({ ...StateLabel.forDocument(detail.state).descriptionWith({ word: state.render(), facts: stateFacts.render() }), wrap: true })}
        </div>
      </div>`
  }

  /**
   * The buttons, small, in the caller's order, in a row that wraps; no row
   * without buttons, so the gap above the details stays one.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult | typeof nothing}
   */
  static buttonsFor (detail) {
    const { buttons } = detail.slots
    if (buttons.length === 0) return nothing
    // A button keeps no state of its own, so it can follow its place rather than a key.
    return html`<div class="tw:flex tw:flex-wrap tw:gap-2">${buttons.map(button => button.render({ size: 'small' }))}</div>`
  }
}
