import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'

/**
 * A short line with an icon, next to what it is about: under a field for
 * validation, or in a row. It always says in words what is wrong and what to
 * do; the variant gives it its colour and icon shape, so it never relies on
 * colour alone. Every word comes from the caller.
 *
 * Under a field, the field points `aria-describedby` at the message's `id`
 * and sets `aria-invalid`, so screen readers read it with the field. A
 * message that appears while focus is elsewhere (a button was pressed) sets
 * `announce`: danger becomes an alert, the others a status.
 *
 * @example
 * html`
 *   <input id="name" aria-invalid="true" aria-describedby="name-message">
 *   ${InlineMessage.render({ variant: 'danger', id: 'name-message', slots: { default: 'Give the document a name.' } })}`
 *
 * @example
 * // after Connect failed: focus is on the button, so the message is announced
 * InlineMessage.render({ variant: 'danger', id: 'code-message', values: { announce: true }, slots: { default: reason } })
 */
export class InlineMessageComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span', 'p'] })
    this.classes('tw:m-0 tw:inline-flex tw:items-start tw:gap-1.5 tw:font-ui tw:text-xs tw:leading-4 tw:font-semibold')
    // the icon draws in the text colour, so the variant colours it too
    this.variants('variant', {
      default: 'tw:text-ink-muted',
      success: 'tw:text-success',
      attention: 'tw:text-attention',
      danger: 'tw:text-danger'
    }, { default: 'default' })
    this.value('announce', StimulusValueTypes.Boolean)
    this.rendersOne('default', { required: true })
    this.attribute({ role: ({ announce, variant }) => (announce ? (variant === 'danger' ? 'alert' : 'status') : null) })
  }

  /**
   * The variant's icon, 14px and 1px lower to sit on the first line, then
   * the words, in a box of their own so they wrap beside the icon.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const icon = { default: 'info', success: 'check', attention: 'alert', danger: 'no-access' }[this.variant]
    return html`
      ${IconComponent.render({ values: { name: icon }, classes: { 'tw:size-4': false, 'tw:size-3.5': true, 'tw:mt-px': true } })}
      <span>${this.slots.default.render()}</span>`
  }
}
