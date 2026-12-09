import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { CodeInputController } from './code_input_controller.js'
import { FolderPickerController } from './folder_picker_controller.js'
import { InlineMessageController } from './inline_message_controller.js'
import { SelectController } from './select_controller.js'
import { TextController } from './text_controller.js'
import { TextInputController } from './text_input_controller.js'

// FormControl's grid, exported so ConfigurationEditor's rows of its own line their labels up with its fields.

/** The label above the field (a column), or beside it (a grid, with the caption and the message under the field). */
export const FORM_CONTROL_LAYOUTS = {
  vertical: 'tw:flex tw:flex-col tw:gap-1.5 tw:min-w-0',
  horizontal: 'tw:grid tw:items-center tw:gap-y-1.5 tw:min-w-0'
}

/** The label column only exists in the horizontal layout: behind its data attribute. */
export const FORM_CONTROL_LABEL_WIDTHS = {
  wide: 'tw:data-[layout=horizontal]:grid-cols-[6rem_minmax(0,1fr)] tw:data-[layout=horizontal]:gap-x-3',
  narrow: 'tw:data-[layout=horizontal]:grid-cols-[3rem_minmax(0,1fr)] tw:data-[layout=horizontal]:gap-x-2'
}

/**
 * The required mark after the label: for sighted users only, since an input says "required" itself. A folder
 * picker's button can't, and needs no word for it: it always holds a folder.
 */
const REQUIRED_MARK = html`<span class="tw:text-danger" aria-hidden="true"> *</span>`

/**
 * One field with everything around it: a label, a required mark, one control
 * (a TextInput, a Select, a CodeInput or a FolderPicker's field), a caption
 * and a validation message, wired together. The label is a `<label for>` the
 * control's input (the picker's button, which the label and its path name
 * through `aria-labelledby`, since `<label for>` would drop the path), the
 * caption and the message describe it (`aria-describedby`), and the control
 * gets `required` and, while the message shows, `invalid`. An input writes
 * `required` as `aria-required`; the picker's button can't (ARIA allows none
 * on a button), so the mark says it there. Every word comes from the caller.
 *
 * The view decides what is wrong; FormControl decides when to say so. The
 * view passes `validation` (and `invalid: true` with a danger one) whenever
 * the value is wrong, and nothing when it is fine. The message shows once
 * the field is `touched`: when the user changed it and left it (its native
 * `change` event), or when the view sets `touched` (on submit, or for an
 * answer from outside).
 *
 * `inactive` makes the control inactive, while a form is being sent. An
 * inactive field can't be changed, so it can't be wrong: its message waits
 * until it is active again. Set it on FormControl, not on the control:
 * FormControl's wins.
 *
 * @example
 * // Rename (Op11): label above, a TextInput
 * FormControl.render({
 *   invalid: Boolean(this.nameError),
 *   slots: {
 *     label: 'Name',
 *     textInput: { values: { value: this.name }, actions: { input: this.boundMethodToChildComponent('nameChanged') } },
 *     validation: this.nameError ? { variant: 'danger', slots: { default: this.nameError } } : null
 *   }
 * })
 *
 * @example
 * // Configurations (Cp03): the label in a 96px column, a caption under the field
 * FormControl.render({
 *   layout: 'horizontal',
 *   slots: { label: 'Site', textInput: { size: 'small', values: { value: this.site } }, caption: this.siteCaption }
 * })
 *
 * @example
 * // New download (Fn04): the folder picker's button in a 48px column. Choosing
 * // a folder is no native change: a view that validates it sets `touched`.
 * FormControl.render({
 *   layout: 'horizontal',
 *   labelWidth: 'narrow',
 *   slots: {
 *     label: 'Folder',
 *     folderPicker: {
 *       values: { path: this.folder.path, selectedId: this.folder.id, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
 *       props: { folders: this.folders },
 *       slots: { hint: 'Only folders are listed, never your documents.' },
 *       actions: { choose: this.boundMethodToChildComponent('folderChosen'), expand: this.boundMethodToChildComponent('listFolder') }
 *     }
 *   }
 * })
 */
export class FormControlController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.variants('layout', FORM_CONTROL_LAYOUTS, { default: 'vertical' })
    this.variants('labelWidth', FORM_CONTROL_LABEL_WIDTHS, { default: 'wide' })
    // no look of their own: the control draws them, invalid while the message shows
    this.variants('invalid', { false: '', true: '' }, { default: false })
    this.variants('inactive', { false: '', true: '' }, { default: false })
    this.value('required', StimulusValueTypes.Boolean)
    this.value('touched', StimulusValueTypes.Boolean)
    this.rendersOne('label', { required: true })
    // completed by the template with the input's id the label points at, which the control's own rule needs
    this.rendersOne('textInput', { component: TextInputController, completedInTemplate: true })
    this.rendersOne('select', { component: SelectController, completedInTemplate: true })
    this.rendersOne('codeInput', { component: CodeInputController, completedInTemplate: true })
    this.rendersOne('folderPicker', { component: FolderPickerController, completedInTemplate: true })
    this.rendersOne('caption')
    this.rendersOne('validation', { component: InlineMessageController })
    this.actions({ change: 'change' })

    this.validates('mustHaveExactlyOneControl')
  }

  /**
   * One field, one label: a text field, a select, a code or a folder.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveExactlyOneControl ({ slots }) {
    return [slots.textInput, slots.select, slots.codeInput, slots.folderPicker].filter(Boolean).length === 1
  }

  /**
   * The label, the control, then the caption and the message. In the
   * horizontal layout the label takes the first column, and the caption and
   * the message line up under the field in the second.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const horizontal = this.layout === 'horizontal'
    const inputId = `${this.id}-input`
    const labelId = `${this.id}-label`
    const control = this.slots.textInput ?? this.slots.select ?? this.slots.codeInput ?? this.slots.folderPicker
    // before the user is done with the field, or while it is inactive, a message the view passes waits
    const message = this.touched && !this.inactive ? this.slots.validation : undefined
    const describedby = [this.slots.caption && `${this.id}-caption`, message && `${this.id}-validation`]
      .filter(Boolean).join(' ')

    // a flex label, so the Text's line alone sets its height: small and muted beside the field, or above it
    const label = this.htmlTag('label', { id: labelId, attributes: { for: inputId }, classes: horizontal ? 'tw:flex' : 'tw:flex tw:self-start' })
    const labelText = TextController.render({
      font: 'ui',
      weight: 'semibold',
      size: horizontal ? 'small' : 'medium',
      tone: horizontal ? 'muted' : 'default',
      slots: { default: html`${this.slots.label}${this.required ? REQUIRED_MARK : nothing}` }
    })
    // the folder picker's button takes its name from the label and its path (#259); an input's value needs no name
    const values = { inputId, describedby, required: this.required, ...(this.slots.folderPicker ? { labelledby: labelId } : {}) }
    const under = horizontal ? 'tw:col-start-2' : 'tw:self-start'
    const caption = this.slots.caption &&
      TextController.render({ tag: 'p', id: `${this.id}-caption`, font: 'ui', size: 'small', tone: 'muted', classes: under, slots: { default: this.slots.caption } })
    return html`
      ${label.render(labelText)}
      ${control.render({ inactive: this.inactive, invalid: this.invalid && Boolean(message), values })}
      ${caption || nothing}
      ${message?.render({ id: `${this.id}-validation`, classes: under }) ?? nothing}`
  }

  /** The `change` action's own method, before the caller's: the user changed the field and left it, so its message may show. */
  change () {
    this.touchedValue = true
  }
}
