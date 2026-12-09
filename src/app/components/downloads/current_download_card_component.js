import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { DocumentThumbnailComponent } from '../../../lib/ui_framework/components/document_thumbnail_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { ListItemDescriptionComponent } from '../../../lib/ui_framework/components/list_item_description_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** The states of a download under way, the only ones the side panel pins. */
const UNDER_WAY = ['reading', 'sending', 'paused', 'interrupted']

/**
 * The download in progress, pinned above the side panel's list, for
 * SidePanelPinnedArea's default slot, under the eyebrow the view passes
 * ("Now", or "Interrupted"). A small DocumentThumbnail, then the title on
 * one line, the link line, the state line (its icon and word in the
 * state's tone, then its facts) and the bar with its percentage.
 *
 * It has no buttons: the same download's row in the list below has them.
 * Nor is it a live region: the bar changes several times a second, so the
 * view announces the outcome when it takes the card away.
 *
 * Every word comes from the caller, translated, with its sizes and its
 * percentage formatted (CU-1), until the Download model exists (#246). The
 * title is an `h2`, under the area header's `h1`. The bar is named by the
 * caller's `label` (the title) and says `progressText` as its value; the
 * percentage beside it is hidden from screen readers, which hear it there.
 *
 * @example
 * SidePanelPinnedArea.render({
 *   slots: {
 *     eyebrow: 'Now',
 *     default: CurrentDownloadCard.render({
 *       values: { state: 'sending', format: 'PDF', progressText: '64%' },
 *       slots: {
 *         title: 'Annual report 2025',
 *         link: 'example-corp.com/investors/annual-report-2025.pdf',
 *         state: 'Sending',
 *         stateFacts: '3.1 of 4.8 MB',
 *         progress: { values: { value: 64, label: 'Annual report 2025' } }
 *       }
 *     })
 *   }
 * })
 */
export class CurrentDownloadCardComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:gap-4 tw:text-ink')
    this.value('state', StimulusValueTypes.String, { default: 'sending', in: UNDER_WAY })
    this.value('format', StimulusValueTypes.String, { default: '' })
    this.value('progressText', StimulusValueTypes.String, { default: '' })
    this.rendersOne('title', { required: true })
    this.rendersOne('link', { required: true })
    // the state's word, then the facts after it
    this.rendersOne('state', { required: true })
    this.rendersOne('stateFacts', { required: true })
    // the caller gives its value and its name; the card sets its size, paused and valueText
    this.rendersOne('progress', { component: ProgressBarComponent, required: true })

    this.validates('progressTextCannotBeEmpty')
  }

  /**
   * The percentage shows beside the bar and is the bar's value in words.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static progressTextCannotBeEmpty ({ progressText }) {
    return progressText.trim() !== ''
  }

  /**
   * The thumbnail, then the title, the link line, the state line and the bar.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { title, link, state, stateFacts } = this.slots
    return html`
      ${DocumentThumbnailComponent.render({ size: 'small', values: { format: this.format } })}
      <div class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-1.5">
        ${HeadingComponent.render({ tag: 'h2', size: 'xsmall', classes: 'tw:truncate', slots: { default: title.render() } })}
        ${ListItemDescriptionComponent.render({ slots: { icon: { values: { name: 'link' } }, default: link.render() } })}
        ${ListItemDescriptionComponent.render(StateLabel.forDownload(this.state).descriptionWith({ word: state.render(), facts: stateFacts.render() }))}
        ${CurrentDownloadCardComponent.barFor(this)}
      </div>`
  }

  /**
   * The bar and its percentage, past the lines' empty 16px icon column, so
   * the bar starts where their words do.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} card
   * @returns {import('lit-html').TemplateResult}
   */
  static barFor (card) {
    return html`
      <div class="tw:grid tw:grid-cols-[16px_minmax(0,1fr)] tw:gap-x-2.5 tw:items-center">
        <span></span>
        <div class="tw:flex tw:items-center tw:gap-3">
          ${card.slots.progress.render({ size: 'small', paused: card.state === 'paused', values: { valueText: card.progressText } })}
          ${TextComponent.render({
            font: 'ui',
            size: 'small',
            tone: 'muted',
            tabular: true,
            aria: { hidden: true },
            classes: 'tw:shrink-0 tw:whitespace-nowrap',
            slots: { default: card.progressText }
          })}
        </div>
      </div>`
  }
}
