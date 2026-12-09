import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/**
 * The 4rem term column the boards draw, in place of DescriptionList's own: prefixed, so it wins over the
 * plain columns class, and only while the list is in columns.
 */
const TERM_COLUMN = 'tw:data-[layout=columns]:grid-cols-[4rem_minmax(0,1fr)]'

/** The follow button's look, whatever the caller passes: a block default ButtonComponent with an arrow before its label. */
const FOLLOW_OPTIONS = { variant: 'default', block: true, slots: { leadingVisual: { values: { name: 'arrow-right' } } } }

/**
 * What New download and the widget show once a download has started, in
 * place of the form the user just sent: a green badge with a check and the
 * title, the document's details, a sentence saying the user can move on,
 * and a button to follow the download. Every word comes from the caller.
 *
 * Its element is a `role="status"` region, so screen readers hear the
 * title without focus moving. The badge is decoration: the title says it
 * in words. Moving focus to the follow button, when it was on the button
 * that disappeared, is the view's job.
 *
 * The outcome sets the details' size and, in columns, their 4rem term
 * column, and the follow button's variant, block and leading icon,
 * replacing any the caller passes.
 *
 * @example
 * // New download (Fn06)
 * DownloadOutcome.render({
 *   slots: {
 *     title: 'Download started',
 *     details: { slots: { items: [
 *       { slots: { term: 'Name', default: download.name } },
 *       { slots: { term: 'Folder', default: download.folderPath } }
 *     ] } },
 *     default: 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.',
 *     follow: { slots: { default: 'Follow it in YoLeo' }, actions: { press: this.boundMethodToChildComponent('followDownload') } }
 *   }
 * })
 *
 * @example
 * // the widget's card (Wx14): tighter, and its own sentence
 * DownloadOutcome.render({ spacing: 'compact', slots: { …, default: 'You can keep reading: YoLeo carries on and tells you when it’s on your reMarkable.' } })
 */
export class DownloadOutcomeComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.attribute({ role: 'status' })
    this.classes('tw:flex tw:flex-col tw:min-w-0')
    this.variants('spacing', { roomy: 'tw:gap-7', compact: 'tw:gap-4' }, { default: 'roomy' })
    this.rendersOne('title', { required: true })
    this.rendersOne('details', { component: DescriptionListComponent, required: true })
    this.rendersOne('default', { required: true })
    this.rendersOne('follow', { component: ButtonComponent, required: true })
  }

  /**
   * The badge row, the details, the sentence and the follow button, one
   * under the other.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const badge = this.htmlTag('span', {
      classes: 'tw:flex tw:size-7 tw:shrink-0 tw:items-center tw:justify-center tw:bg-success tw:text-success-on',
      aria: { hidden: true }
    })
    return html`
      <div class="tw:flex tw:items-center tw:gap-3">
        ${badge.render(IconComponent.render({ values: { name: 'check' } }))}
        ${TextComponent.render({ font: 'ui', weight: 'semibold', tone: 'success', slots: { default: this.slots.title.render() } })}
      </div>
      ${this.slots.details.render({ size: 'small', classes: TERM_COLUMN })}
      ${TextComponent.render({ tag: 'p', font: 'ui', size: 'mediumSmall', tone: 'muted', slots: { default: this.slots.default.render() } })}
      ${this.slots.follow.render(FOLLOW_OPTIONS)}`
  }
}
