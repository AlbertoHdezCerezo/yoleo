import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { FormControlComponent } from '../../../lib/ui_framework/components/form_control_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** The numbered lines: the interface font at Text's medium size, so the numbers match the lines beside them. */
const INSTRUCTIONS = 'tw:m-0 tw:pl-5 tw:list-decimal tw:flex tw:flex-col tw:gap-1.5 tw:font-ui tw:text-sm tw:leading-5'

/**
 * The body of the pairing step (UC1, PA-1): the numbered instructions for
 * getting a pairing code at my.remarkable.com, then the "Pairing code"
 * field, a FormControl holding the CodeInput. The heading, the intro and
 * the footer with Back and Connect are the wizard card's.
 *
 * It lays the two parts out and makes the instructions a real ordered list.
 * What they say, whether the code is wrong and what Connect does are the
 * view's, and so are the states, all FormControl's: typing (PairP3) sets
 * nothing; connecting (PairS1) sets `inactive`; refused (PairS2) passes a
 * danger `validation` with `invalid` and the value `touched`, since the
 * failure comes from Connect's answer, not from the user leaving the field.
 *
 * The field's id is `<id>-code`, so its CodeInput's input is
 * `<id>-code-input`: the view moves focus there when Connect fails. The
 * block holds no code (SE-5): it lives only in the CodeInput.
 *
 * @example
 * // PairP3: typing; PairS1: connecting; PairS2: the code didn't work
 * PairingCodeBlock.render({
 *   slots: {
 *     instructions: [
 *       html`On a computer, sign in to your reMarkable account at ${Link.render({
 *         attributes: { href: 'https://my.remarkable.com' },
 *         values: { external: true, externalHint: '(opens in a new tab)' },
 *         slots: { default: 'my.remarkable.com' }
 *       })}.`,
 *       'Open the page for connecting a new app and get a one-time code.',
 *       'Enter the eight characters below. The code works once and expires soon.'
 *     ],
 *     code: {
 *       inactive: this.connecting,
 *       invalid: Boolean(this.failure),
 *       values: { touched: Boolean(this.failure) },
 *       slots: {
 *         label: 'Pairing code',
 *         codeInput: { actions: { input: this.boundMethodToChildComponent('codeChanged') } },
 *         caption: this.connecting || this.failure ? null : 'Letters and numbers. Capitals or not, it doesn’t matter.',
 *         validation: this.failure ? { variant: 'danger', slots: { default: this.failure } } : null
 *       }
 *     }
 *   }
 * })
 */
export class PairingCodeBlockComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-5')
    this.rendersMany('instructions', { required: true })
    this.rendersOne('code', { component: FormControlComponent, required: true })
  }

  /**
   * The instructions in an ordered list, each line in a Text, then the field.
   * Lines are placed by position, not with repeat(): a line has no state of
   * its own to follow it.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const lines = this.slots.instructions.map(line => html`<li>${TextComponent.render({ font: 'ui', size: 'medium', slots: { default: line.render() } })}</li>`)
    return html`
      ${this.htmlTag('ol', { classes: INSTRUCTIONS }).render(lines)}
      ${this.slots.code.render({ id: `${this.id}-code` })}`
  }
}
