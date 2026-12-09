import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { CardController } from '../common/card_controller.js'
import { DocumentThumbnailController } from '../common/document_thumbnail_controller.js'
import { ListItemDescriptionController } from '../common/list_item_description_controller.js'
import StateLabel from '../common/state_label.js'
import { TextController } from '../common/text_controller.js'

/**
 * The small card inside a notice's details that shows the download the
 * notice is about: a Card holding the download's thumbnail, then its title
 * on one line, its link and its state line ("Failed · 2 attempts"), the
 * state's icon and word in the state's tone.
 *
 * It shows; it does not act. The notice's own buttons ("Open the
 * download", "Try again") do, and the card is not clickable. It has no
 * heading: NoticeDetail puts the eyebrow "The download" above it.
 *
 * Every word comes from the caller, formatted and translated, until the
 * Download model is used (#246). The slots are named as DownloadDetail's,
 * so a view passes a download the same way to both. The thumbnail is
 * hidden from screen readers; a cut title or link is still read whole.
 *
 * @example
 * LinkedDownloadCard.render({
 *   values: { state: 'failed', format: '' },
 *   slots: {
 *     title: 'Quarterly letter, Q3',
 *     link: 'letters.example.org/2026/q3/quarterly-letter.pdf',
 *     state: 'Failed',
 *     stateFacts: '2 attempts'
 *   }
 * })
 */
export class LinkedDownloadCardController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // No box of its own: the Card is the box.
    this.classes('tw:contents')
    this.value('state', StimulusValueTypes.String, { default: 'queued', in: StateLabel.downloadStates })
    // the thumbnail's format tile; empty draws the sheet
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.rendersOne('title', { required: true })
    this.rendersOne('link', { required: true })
    // the state's word, then the facts after it, when there are any
    this.rendersOne('state', { required: true })
    this.rendersOne('stateFacts')
  }

  /**
   * A Card whose body is the thumbnail, then the title, the link and the
   * state line in a column.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { title, link, state, stateFacts } = this.slots
    return CardController.render({
      slots: {
        default: html`
          <div class="tw:flex tw:gap-3">
            ${DocumentThumbnailController.render({ size: 'xsmall', values: { format: this.format } })}
            <div class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-1.5">
              ${TextController.render({ size: 'large', truncate: 'oneLine', slots: { default: title } })}
              ${ListItemDescriptionController.render({ slots: { icon: { values: { name: 'link' } }, default: link } })}
              ${ListItemDescriptionController.render(StateLabel.forDownload(this.state).descriptionWith({ word: state, facts: stateFacts }))}
            </div>
          </div>`
      }
    })
  }
}
