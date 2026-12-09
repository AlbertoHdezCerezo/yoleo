import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { TextComponent } from './text_component.js'

/**
 * A native `<input type="checkbox">`, restyled as a square with the theme's
 * tick, inside a `<label>` with its text and an optional caption, so the
 * whole row is clickable. Checked, indeterminate (the dash: "some, not all"),
 * inactive and invalid. Every word comes from the caller.
 *
 * The checkbox keeps what the user did: a click copies the new state into
 * `checked` (and clears `indeterminate`) before the caller's `change` runs,
 * so a later re-render keeps it. Inactive boxes stay in the Tab order
 * (`aria-disabled`, never `disabled`) and a click does not change them.
 *
 * @example
 * Checkbox.render({
 *   values: { checked: true },
 *   slots: { default: 'Always use this folder for arxiv.org' },
 *   actions: { change: this.boundMethodToChildComponent('rememberFolder') }   // event.target is the input
 * })
 *
 * @example
 * // a row's selection: the name is hidden, the row shows the title next to it
 * Checkbox.render({ labelVisuallyHidden: true, values: { checked: row.selected }, slots: { default: t('select-row', { title: row.title }) } })
 */
export class CheckboxComponent extends BaseComponent {
  static {
    this.defaultTag('label', { allowed: ['label'] })
    this.classes('tw:flex tw:items-start tw:gap-2.5 tw:cursor-pointer tw:text-ink')
    // With a hidden label, a 24px box around the 18px square (WCAG 2.2 target size).
    this.variants('labelVisuallyHidden', {
      false: '',
      true: 'tw:data-[label-visually-hidden=true]:inline-flex tw:data-[label-visually-hidden=true]:items-center ' +
        'tw:justify-center tw:size-6'
    }, { default: false })
    // Behind its own data attribute, so it wins over the base's plain cursor and colour.
    this.variants('inactive', {
      false: '',
      true: 'tw:data-[inactive=true]:cursor-not-allowed tw:data-[inactive=true]:text-hint'
    }, { default: false })
    // the red edge is the input's, from its aria-invalid
    this.variants('invalid', { false: '', true: '' }, { default: false })

    this.value('checked', StimulusValueTypes.Boolean, { default: false })
    this.value('indeterminate', StimulusValueTypes.Boolean, { default: false })
    this.value('name', StimulusValueTypes.String, { default: '' })
    this.value('value', StimulusValueTypes.String, { default: '' })
    this.rendersOne('default', { required: true })
    this.rendersOne('caption')
    this.target('input')
    this.actions({ change: 'change' })
  }

  /**
   * The input, then the label text and the caption. The input's states are
   * the browser's and ARIA's own, written so that no two for the same
   * property apply together: indeterminate wins over checked, as the browser
   * draws it, and inactive wins over invalid.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const box = 'tw:appearance-none tw:shrink-0 tw:size-4.5 tw:m-0 tw:border tw:bg-center tw:bg-no-repeat ' +
      'tw:bg-surface tw:border-edge tw:cursor-pointer ' +
      // forced colours drop the fill and the tick image, so the browser draws its own box in system colours
      'tw:forced-colors:appearance-auto ' +
      // the tick and the dash are theme images, so they follow light and dark
      'tw:checked:not-indeterminate:bg-(image:--yo-check-image) tw:indeterminate:bg-(image:--yo-dash-image) ' +
      // the fill: ink when checked or indeterminate; inactive, page, or hint when checked, so the tick still shows
      'tw:not-aria-disabled:checked:bg-ink tw:not-aria-disabled:not-checked:indeterminate:bg-ink ' +
      'tw:aria-disabled:checked:bg-hint tw:aria-disabled:not-checked:indeterminate:bg-hint ' +
      'tw:aria-disabled:not-checked:not-indeterminate:bg-page ' +
      'tw:aria-disabled:border-line tw:aria-disabled:cursor-not-allowed tw:not-aria-disabled:aria-invalid:border-danger ' +
      'tw:focus-visible:outline tw:focus-visible:outline-edge tw:focus-visible:outline-offset-0 ' +
      // lined up with the first line of a visible label: behind the label's own data attribute
      'tw:[[data-label-visually-hidden=false]>&]:mt-px'
    const labelId = `${this.id}-label`
    const captionId = `${this.id}-caption`
    // `checked` is only the starting state: checkedValueChanged and indeterminateValueChanged set the
    // input's properties, which a template can't. The input is named by the label text alone, since the
    // wrapping label also holds the caption, which describes it.
    const input = this.htmlTag('input', {
      attributes: { type: 'checkbox', name: this.name || null, value: this.value || null, checked: this.checked },
      aria: {
        labelledby: labelId,
        describedby: this.slots.caption.hasContent ? captionId : null,
        disabled: this.inactive || null,
        invalid: this.invalid || null
      },
      classes: box,
      stimulus: [this.stimulus.target('input'), this.stimulus.action('click', 'guard')]
    })
    if (this.labelVisuallyHidden) {
      return html`${input.render()}${this.htmlTag('span', { id: labelId, classes: 'tw:sr-only' }).render(this.slots.default.render())}`
    }
    // the label text takes its colour from the label, so inactive greys it
    const label = TextComponent.render({ id: labelId, font: 'ui', classes: { 'tw:text-ink': false }, slots: { default: this.slots.default.render() } })
    const caption = this.slots.caption.hasContent &&
      TextComponent.render({ id: captionId, font: 'ui', size: 'small', tone: 'muted', slots: { default: this.slots.caption.render() } })
    return html`
      ${input.render()}
      <span class="tw:flex tw:flex-col">${label}${caption || nothing}</span>`
  }

  /**
   * Inactive, stops the click from changing the box, so no change is fired
   * and the caller's action never runs. A click on the label text, and Space,
   * click the input too.
   *
   * @param {MouseEvent} event
   */
  guard (event) {
    if (this.inactiveValue) event.preventDefault()
  }

  /** The change action's own method, before the caller's: keeps what the user did. */
  change () {
    this.checkedValue = this.inputTarget.checked
    this.indeterminateValue = false
  }

  /** @param {boolean} checked */
  checkedValueChanged (checked) {
    this.inputTarget.checked = checked
  }

  /** @param {boolean} indeterminate */
  indeterminateValueChanged (indeterminate) {
    this.inputTarget.indeterminate = indeterminate
  }
}
