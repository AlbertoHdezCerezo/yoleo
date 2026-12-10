import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { ListItemDescriptionComponent } from '../../../lib/ui_framework/components/list_item_description_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { LinkedDownloadCardComponent } from './linked_download_card_component.js'

/** The title's HeadingComponent size on each surface: the boards' 17px and 22px, in the library's sizes, as DocumentDetail. */
const TITLE_SIZES = { popup: 'xsmall', sidePanel: 'xsmall', manager: 'small' }

/**
 * One notice in full, the one details pattern of every surface (decision
 * 5): the Manager's detail pane, the side panel's pinned "Selected" area
 * and the popup's drill-in. Top to bottom: the heading (the title, cut
 * after two lines, then the kind line from StateLabel, its icon and word in
 * the kind's tone, with the time), the message in full, the caller's
 * buttons in a wrapping row, then, for a notice about a download, the
 * eyebrow "The download" and its LinkedDownloadCard.
 *
 * It follows DocumentDetail (#276): the surface sets the title's size, the
 * pane sets every button small, and every word and button comes from the
 * caller, translated and formatted, until a Notice model exists. Notices
 * are not selected for a batch, so the pane offers nothing to select. The
 * title is an `h2`, under the area header's `h1`, and the eyebrow sits in
 * an `h3`, so the outline reads h1, h2, h3. The title has the id
 * `<id>-title` and `tabindex="-1"`, so a view opening the pane can move
 * focus to it.
 *
 * @example
 * Notices.NoticeDetail.render({
 *   surface: 'manager',
 *   values: { kind: 'failed', linkedDownloadLabel: 'The download' },
 *   slots: {
 *     title: 'Couldn’t send “Quarterly letter, Q3”',
 *     kind: 'Failed',
 *     time: 'Today, 10:48',
 *     message: 'The website refused access (403).',
 *     buttons: [
 *       { variant: 'primary', slots: { default: 'Open the download', leadingVisual: { values: { name: 'list' } } }, actions: { press: this.boundMethodToChildComponent('openDownload') } },
 *       { slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } }, actions: { press: this.boundMethodToChildComponent('tryAgain') } },
 *       { variant: 'invisible', slots: { default: 'Remove', leadingVisual: { values: { name: 'trash' } } }, actions: { press: this.boundMethodToChildComponent('remove') } }
 *     ],
 *     linkedDownload: {
 *       values: { state: 'failed', format: '' },
 *       slots: { title: 'Quarterly letter, Q3', link: 'letters.example.org/2026/q3/quarterly-letter.pdf', state: 'Failed', stateFacts: '2 attempts' }
 *     }
 *   }
 * })
 */
export class NoticeDetailComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-5 tw:min-w-0 tw:text-ink')
    // Its look is the title's size, which the template passes the Heading; the Manager's pane is at most 640px wide (Nm01).
    this.variants('surface', { popup: '', sidePanel: '', manager: 'tw:max-w-160' }, { default: 'popup' })
    this.value('kind', StimulusValueTypes.String, { default: 'onYourRemarkable', in: StateLabel.noticeKinds })
    // the eyebrow above the card ("The download")
    this.value('linkedDownloadLabel', StimulusValueTypes.String, { default: '' })
    this.rendersOne('title', { required: true })
    // the kind's word ("Failed"), then the time after it
    this.rendersOne('kind', { required: true })
    this.rendersOne('time', { required: true })
    this.rendersOne('message', { required: true })
    this.rendersMany('buttons', { component: ButtonComponent })
    this.rendersOne('linkedDownload', { component: LinkedDownloadCardComponent })

    this.validates('linkedDownloadNeedsItsLabel')
  }

  /**
   * The card has no heading of its own: `linkedDownloadLabel` names it.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static linkedDownloadNeedsItsLabel ({ linkedDownloadLabel, slots }) {
    return !slots.linkedDownload.hasContent || linkedDownloadLabel !== ''
  }

  /**
   * The heading, the message, the buttons, then the download.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${NoticeDetailComponent.headingFor(this)}
      ${TextComponent.render({ tag: 'p', font: 'ui', size: 'medium', classes: 'tw:wrap-break-word', slots: { default: this.slots.message.render() } })}
      ${NoticeDetailComponent.buttonsFor(this)}
      ${NoticeDetailComponent.linkedDownloadFor(this)}`
  }

  /**
   * The title, then the kind line with the time.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult}
   */
  static headingFor (detail) {
    const { title, kind, time } = detail.slots
    return html`
      <div class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0">
        ${HeadingComponent.render({ tag: 'h2', id: `${detail.id}-title`, attributes: { tabindex: '-1' }, size: TITLE_SIZES[detail.surface], classes: 'tw:line-clamp-2 tw:wrap-break-word', slots: { default: title.render() } })}
        ${ListItemDescriptionComponent.render({ ...StateLabel.forNotice(detail.kind).descriptionWith({ word: kind.render(), facts: time.render() }), wrap: true })}
      </div>`
  }

  /**
   * The buttons, small, in the caller's order, in a row that wraps; no row
   * without buttons, so the gaps stay one each.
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

  /**
   * The eyebrow in an `h3`, then the card, for a notice about a download.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} detail
   * @returns {import('lit-html').TemplateResult | typeof nothing}
   */
  static linkedDownloadFor (detail) {
    const { linkedDownload } = detail.slots
    if (!linkedDownload.hasContent) return nothing
    return html`
      <div class="tw:flex tw:flex-col tw:gap-3">
        <h3 class="tw:m-0 tw:flex">${EyebrowComponent.render({ slots: { default: detail.linkedDownloadLabel } })}</h3>
        ${linkedDownload.render()}
      </div>`
  }
}
