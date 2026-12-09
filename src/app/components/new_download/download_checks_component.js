import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { DownloadCheckComponent } from './download_check_component.js'

/**
 * The "Things to check" box of New download and the link widget: what YoLeo
 * found after reading the link that the user should know before sending,
 * one DownloadCheck per line, in the order the view gives (blocking ones
 * first). The button under the box (Download again, Try again) is the
 * form's, not the box's.
 *
 * A link that isn't a web address at all is not a check: it is a field
 * error, an InlineMessage under the link field (Fn10). Everything found
 * after reading the link goes here (Fn11).
 *
 * The box is a `status` region named by `label`, so screen readers announce
 * the checks politely when they appear. It holds a `<ul>` rather than being
 * one, so the checks keep their list semantics.
 *
 * @example
 * // sent before (Fn15)
 * DownloadChecks.render({
 *   values: { label: 'Things to check' },
 *   slots: {
 *     checks: [
 *       { slots: { title: 'You sent this before', default: `On ${sentOn}, to ${folderPath}.` } }
 *     ]
 *   }
 * })
 */
export class DownloadChecksComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:border tw:border-line tw:bg-surface tw:text-ink')
    this.value('label', StimulusValueTypes.String, { default: '' })
    this.rendersMany('checks', { component: DownloadCheckComponent, required: true })
    this.attribute({ role: 'status' })
    this.aria({ label: ({ label }) => label })
    this.validates('labelMustBeGiven')
  }

  /**
   * A status region needs a name, or screen readers announce nameless lines.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  /**
   * The checks in a list, a 1px line between two. Placed by position, not
   * with repeat(): a check has no state of its own to follow its item.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`<ul class="tw:m-0 tw:list-none tw:divide-y tw:divide-line tw:p-0">${this.slots.checks.map(slot => slot.render())}</ul>`
  }
}
