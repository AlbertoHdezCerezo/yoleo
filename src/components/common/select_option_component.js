import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * One choice of a Select: a native `<option>` with its value and the label
 * the list shows. Only ever used through Select's `options` slot, which
 * gives it the select's `chosen` value; the chosen option is `selected`.
 *
 * The label is text only, as an `<option>` can't hold markup. `lang` marks a
 * label in another language (each language in its own name), so a screen
 * reader says it in that language. An option has no classes: the open list
 * is drawn by the browser.
 *
 * @example
 * // through Select's options slot
 * Select.render({
 *   values: { inputId: 'language', value: 'en' },
 *   slots: { options: [{ values: { value: 'en', lang: 'en' }, slots: { default: 'English' } }, …] }
 * })
 */
export class SelectOptionComponent extends BaseComponent {
  static {
    this.defaultTag('option', { allowed: ['option'] })
    this.value('value', StimulusValueTypes.String)
    this.value('lang', StimulusValueTypes.String, { default: '' })
    // the Select's value, set by Select only
    this.value('chosen', StimulusValueTypes.String)
    this.rendersOne('default', { required: true })
    this.attribute({
      value: ({ value }) => value,
      lang: ({ lang }) => lang || null,
      selected: ({ value, chosen }) => value === chosen
    })

    this.validates('mustHaveAValue', 'labelMustBeText')
  }

  /**
   * What `change` reports when it is chosen.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveAValue ({ value }) {
    return value !== ''
  }

  /**
   * An `<option>` holds text only: the browser drops any markup inside it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeText ({ slots }) {
    return typeof slots.default.render() === 'string'
  }

  static template () {
    return html`${this.slots.default.render()}`
  }
}
