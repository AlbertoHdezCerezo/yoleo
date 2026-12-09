import { html } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { SelectOptionComponent } from './select_option_component.js'
import { TextInputComponent, BOX, SIZE, STATES } from './text_input_component.js'

/**
 * The browser's own `<select>`, drawn like a TextInput: the ink edge, the
 * same three sizes and the states invalid and inactive, with YoLeo's chevron
 * on the right instead of the native arrow, so the closed field is the same
 * in Chrome and Firefox. The open list, the keyboard and type-ahead are the
 * browser's.
 *
 * It extends TextInput, so it is named the same way: by `label` (its
 * `aria-label`), or by a `<label for>` pointing at `inputId` (FormControl,
 * #71). It always has a value: `value` is the chosen option's, or the first
 * option's when it is not given. Inactive is the one place a native
 * `disabled` is used, since a select has no read-only state and
 * `aria-disabled` alone leaves it usable.
 *
 * @example
 * Select.render({
 *   values: { inputId: 'language', value: this.language },
 *   slots: {
 *     options: [
 *       { values: { value: 'en', lang: 'en' }, slots: { default: 'English' } },
 *       { values: { value: 'de', lang: 'de' }, slots: { default: 'Deutsch' } }
 *     ]
 *   },
 *   actions: { change: this.boundMethodToChildComponent('applyLanguage') }
 * })
 */
export class SelectComponent extends TextInputComponent {
  static {
    this.rendersMany('options', { component: SelectOptionComponent, required: true })

    this.validates('mustHaveAtLeastTwoOptions', 'cannotTakeTextInputOnlyOptions')
  }

  /**
   * A choice of one needs no select.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveAtLeastTwoOptions ({ slots }) {
    return slots.options.length >= 2
  }

  /**
   * The TextInput options that only make sense on a text field: the name
   * editable in place, read-only, the type, placeholder and keyboard, the
   * visuals and action, and `input`. The values are read with their
   * defaults filled in, since the Select renders again with all of them
   * when one of its own changes.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static cannotTakeTextInputOnlyOptions ({ variant, readonly, type, placeholder, inputmode, slots, actions }) {
    return variant !== 'inPlace' && !readonly && type === 'text' && placeholder === '' && inputmode === 'none' &&
      !slots.leadingVisual.hasContent && !slots.trailingVisual.hasContent && !slots.trailingAction.hasContent && !actions.input
  }

  static template () {
    const select = this.htmlTag('select', {
      id: this.inputId || null,
      attributes: { disabled: this.inactive },
      aria: {
        label: this.label || null,
        invalid: this.invalid || null,
        required: this.required || null,
        describedby: this.describedby || null
      },
      // the chevron's room instead of TextInput's right padding
      classes: `${BOX} ${SIZE} ${STATES} tw:pr-9 tw:cursor-pointer`,
      stimulus: [this.stimulus.target('input')]
    })
    // The options are fixed for the life of a select, so lit reusing their elements by position is fine.
    return html`
      ${select.render(this.slots.options.map(option => option.render({ values: { chosen: this.value } })))}
      ${IconComponent.render({
        values: { name: 'chevron-down' },
        classes: 'tw:absolute tw:right-3 tw:pointer-events-none tw:text-ink-muted tw:group-data-[inactive=true]/text-input:text-hint'
      })}`
  }

  /**
   * A new `value` from the caller chooses its option. Without one, the
   * browser's choice stays: the first option.
   *
   * @param {string} value
   */
  valueValueChanged (value) {
    if (value !== '') super.valueValueChanged(value)
  }
}
