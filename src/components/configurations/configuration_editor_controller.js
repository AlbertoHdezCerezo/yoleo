import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Button from '../common/button_controller.js'
import CheckboxGroup from '../common/checkbox_group_controller.js'
import FormControl, { FORM_CONTROL_LABEL_WIDTHS, FORM_CONTROL_LAYOUTS } from '../common/form_control_controller.js'
import InlineMessage from '../common/inline_message_controller.js'
import Text from '../common/text_controller.js'
import TextInput from '../common/text_input_controller.js'
import Toggle from '../common/toggle_controller.js'

/** The fields, then the buttons, 20px apart. */
const FIELDS = 'tw:flex tw:min-w-0 tw:flex-col tw:gap-5'

/** The Size limit and Formats rows: FormControl's horizontal grid with its wide label column, so the four labels line up. */
const ROW = `${FORM_CONTROL_LAYOUTS.horizontal} ${FORM_CONTROL_LABEL_WIDTHS.wide}`

/** The switch, then "No limit" or the number field, 12px on. */
const SIZE_LIMIT = 'tw:flex tw:min-w-0 tw:items-center tw:gap-3'

/** The number field and its unit, 8px apart. */
const SIZE_LIMIT_FIELD = 'tw:flex tw:items-center tw:gap-2'

/** The number field is 80px wide instead of the row's width. */
const SIZE_LIMIT_INPUT = { 'tw:w-full': false, 'tw:w-20': true }

/** The Formats label sits on the boxes' first line (20px), not in the middle of the boxes and their message. */
const ON_THE_FIRST_LINE = 'tw:self-start tw:mt-0.5'

/** The message lines up under the field, in the second column. */
const UNDER_THE_FIELD = 'tw:col-start-2'

/** Save, Cancel and, at the far end, Delete, 8px apart. */
const BUTTONS = 'tw:flex tw:flex-wrap tw:items-center tw:gap-2'

/** Delete sits at the end of the row. */
const AT_THE_END = 'tw:ml-auto'

/**
 * The form for the default configuration or a site's: the Site field (a
 * site only), the Folder field, the Size limit (a switch, then "No limit" or
 * a small number field in MB), the Formats, and Save, Cancel and, for a
 * saved site, Delete at the end of the row. Every label sits in the same
 * 96px column: FormControl's wide one, which the Size limit and Formats rows
 * share. The Configurations view shows it in the popup's expanded row, the
 * side panel's pinned area and the Manager's detail pane; the title above it
 * is the place's own, and names the form through `aria-labelledby`.
 *
 * The editor lays the fields out and says when the user saves. What each
 * field holds, whether it is valid, and what Cancel and Delete do are the
 * view's. It lays the Site and Folder fields out in the label column; it
 * names the switch and the checkbox group by its own labels, lays the boxes
 * in a row, and describes the number field by its message; and it gives the
 * buttons their variants and size. Each replaces what the caller passes.
 *
 * The field shows megabytes and the DownloadConfiguration stores bytes: the
 * view converts, 1 MB being 1,000,000 bytes.
 *
 * It is a real `<form>`: Save, or Enter in the Site field, submits it, and
 * `save` runs without the page navigating. On saving, the fields count as
 * touched, so the message the view passes for a field left wrong shows.
 * The size's message and the Formats group's show as soon as the view
 * passes them: the view decides when.
 *
 * @example
 * // a saved site with a size limit that is wrong (Cp07)
 * ConfigurationEditor.render({
 *   kind: 'site',
 *   sizeLimited: true,
 *   values: { sizeLimitLabel: 'Size limit', noLimitText: 'No limit', unitText: 'MB', formatsLabel: 'Formats' },
 *   aria: { labelledby: 'configuration-arxiv-org-title' },
 *   slots: {
 *     site: { slots: { label: 'Site', caption: 'Applies to links on this site and its subdomains.', textInput: { size: 'small', values: { value: 'arxiv.org', placeholder: 'example.org' } } } },
 *     folder: { slots: { label: 'Folder', folderPicker: { values: { path: '/YoLeo/Papers', selectedId: 'yoleo-papers', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' }, props: { folders }, slots: { hint: 'Only folders are listed, never your documents.' } } } },
 *     sizeLimit: { values: { checked: true }, actions: { change: this.boundMethodToChildComponent('limitSize') } },   // event.detail.checked
 *     sizeLimitInput: { invalid: true, values: { value: '0', label: 'Limit in MB', inputmode: 'numeric' } },
 *     sizeLimitValidation: { variant: 'danger', slots: { default: 'Enter a size above 0 MB.' } },
 *     formats: { slots: { checkboxes: [{ values: { checked: true, value: 'pdf' }, slots: { default: 'PDF' } }, { values: { checked: true, value: 'epub' }, slots: { default: 'EPUB' } }] } },
 *     submit: { inactive: true, slots: { default: 'Save' } },
 *     cancel: { slots: { default: 'Cancel' }, actions: { press: this.boundMethodToChildComponent('stopEditing') } },
 *     delete: { slots: { default: 'Delete', leadingVisual: { values: { name: 'trash' } } }, actions: { press: this.boundMethodToChildComponent('confirmDelete') } }
 *   },
 *   actions: { save: this.boundMethodToChildComponent('saveConfiguration') }
 * })
 */
export default class ConfigurationEditor extends BaseComponent {
  static {
    this.defaultTag('form', { allowed: ['form'] })
    this.classes('tw:flex tw:min-w-0 tw:flex-col tw:gap-5')
    // no look of their own: they choose the parts
    this.variants('kind', { default: '', site: '' }, { default: 'default' })
    this.variants('sizeLimited', { false: '', true: '' }, { default: false })
    this.value('sizeLimitLabel', StimulusValueTypes.String, { default: '' })
    this.value('noLimitText', StimulusValueTypes.String, { default: '' })
    this.value('unitText', StimulusValueTypes.String, { default: '' })
    this.value('formatsLabel', StimulusValueTypes.String, { default: '' })
    // set by the form itself: how often it was saved, so the fields count as touched
    this.value('submissions', StimulusValueTypes.Number)
    this.rendersOne('site', { component: FormControl })
    this.rendersOne('folder', { component: FormControl, required: true })
    // completed by the template with the Size limit label, which names the switch
    this.rendersOne('sizeLimit', { component: Toggle, required: true, completedInTemplate: true })
    this.rendersOne('sizeLimitInput', { component: TextInput })
    this.rendersOne('sizeLimitValidation', { component: InlineMessage })
    // completed by the template with the Formats label, which names the group
    this.rendersOne('formats', { component: CheckboxGroup, required: true, completedInTemplate: true })
    this.rendersOne('submit', { component: Button, required: true })
    this.rendersOne('cancel', { component: Button, required: true })
    this.rendersOne('delete', { component: Button })
    this.actions({ save: 'submit' })

    this.validates('wordsMustBeGiven', 'siteNeedsItsSiteField', 'defaultHasNoSiteField', 'defaultHasNoDelete',
      'sizeLimitedNeedsItsInput')
  }

  /**
   * The editor draws the Size limit and Formats labels, "No limit" and the
   * unit itself: the caller gives their words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static wordsMustBeGiven ({ sizeLimitLabel, noLimitText, unitText, formatsLabel }) {
    return [sizeLimitLabel, noLimitText, unitText, formatsLabel].every(Boolean)
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a site's configuration has its Site field
   */
  static siteNeedsItsSiteField ({ kind, slots }) {
    return kind !== 'site' || Boolean(slots.site)
  }

  /**
   * The default applies to every website, so it has none to edit.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static defaultHasNoSiteField ({ kind, slots }) {
    return kind !== 'default' || !slots.site
  }

  /**
   * There is always a default configuration: it can't be deleted.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static defaultHasNoDelete ({ kind, slots }) {
    return kind !== 'default' || !slots.delete
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a size limit has its number field
   */
  static sizeLimitedNeedsItsInput ({ sizeLimited, slots }) {
    return !sizeLimited || Boolean(slots.sizeLimitInput)
  }

  /**
   * The fields (Site, Folder, Size limit, Formats), then the buttons.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const sizeLimitLabelId = `${this.id}-size-limit-label`
    const formatsLabelId = `${this.id}-formats-label`
    // completed whatever the editor's values, so render() validates the caller's switch and group (see "Slots" in docs/design/components.md)
    const sizeLimit = this.slots.sizeLimit.render({ aria: { labelledby: sizeLimitLabelId } })
    const formats = this.slots.formats.render({ direction: 'horizontal', aria: { labelledby: formatsLabelId } })

    const touched = this.submissions > 0
    // a field the view marks touched itself stays so until the form is saved
    const field = (slot, name) => slot.render({ id: `${this.id}-${name}`, layout: 'horizontal', labelWidth: 'wide', values: touched ? { touched } : {} })
    const label = (id, words, classes = '') => Text.render({ id, font: 'ui', weight: 'semibold', size: 'small', tone: 'muted', classes, slots: { default: words } })
    const row = this.htmlTag('div', { classes: ROW, data: { layout: 'horizontal' } })

    const buttons = html`
      ${this.slots.submit.render({ variant: 'primary', size: 'small', attributes: { type: 'submit' } })}
      ${this.slots.cancel.render({ variant: 'invisible', size: 'small' })}
      ${this.slots.delete?.render({ variant: 'invisible', size: 'small', classes: AT_THE_END }) ?? nothing}`
    return html`
      ${this.htmlTag('div', { classes: FIELDS }).render(html`
        ${this.slots.site ? field(this.slots.site, 'site') : nothing}
        ${field(this.slots.folder, 'folder')}
        ${row.render(html`${label(sizeLimitLabelId, this.sizeLimitLabel)}${ConfigurationEditor.sizeLimitFor(this, sizeLimit)}`)}
        ${row.render(html`${label(formatsLabelId, this.formatsLabel, ON_THE_FIRST_LINE)}${formats}`)}`)}
      ${this.htmlTag('div', { classes: BUTTONS }).render(buttons)}`
  }

  /**
   * The Size limit's second column: the switch, then "No limit", or the
   * number field and the unit with the size's message under them.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} editor
   * @param {unknown} sizeLimit the switch, completed
   * @returns {import('lit-html').TemplateResult}
   */
  static sizeLimitFor (editor, sizeLimit) {
    const words = (text) => Text.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', slots: { default: text } })
    if (!editor.sizeLimited) return html`<div class=${SIZE_LIMIT}>${sizeLimit}${words(editor.noLimitText)}</div>`

    const messageId = `${editor.id}-size-limit-validation`
    const message = editor.slots.sizeLimitValidation
    const input = editor.slots.sizeLimitInput.render({
      size: 'small',
      classes: SIZE_LIMIT_INPUT,
      values: { describedby: message ? messageId : '' }
    })
    return html`
      <div class=${SIZE_LIMIT}>${sizeLimit}<div class=${SIZE_LIMIT_FIELD}>${input}${words(editor.unitText)}</div></div>
      ${message?.render({ id: messageId, classes: UNDER_THE_FIELD }) ?? nothing}`
  }

  /**
   * The save action's own method, before the caller's: the page never
   * navigates, and the fields count as touched from now on.
   *
   * @param {SubmitEvent} event
   */
  save (event) {
    event.preventDefault()
    this.submissionsValue += 1
  }
}
