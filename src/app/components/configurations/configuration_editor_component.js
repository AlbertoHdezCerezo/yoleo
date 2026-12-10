import { BYTES_IN_A_MEGABYTE, SUPPORTED_FORMATS } from '../../models/download_configuration.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ArgumentError, describe } from '../../../lib/ui_framework/errors.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CheckboxGroupComponent } from '../../../lib/ui_framework/components/checkbox_group_component.js'
import { FormControlComponent, FORM_CONTROL_LABEL_WIDTHS, FORM_CONTROL_LAYOUTS } from '../../../lib/ui_framework/components/form_control_component.js'
import { InlineMessageComponent } from '../../../lib/ui_framework/components/inline_message_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { TextInputComponent } from '../../../lib/ui_framework/components/text_input_component.js'
import { ToggleComponent } from '../../../lib/ui_framework/components/toggle_component.js'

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

/** The DownloadConfiguration's attributes each kind's editor has a field for, so the ones whose errors it shows. */
const EDITED_ATTRIBUTES = Object.freeze({
  default: ['folderPath', 'sizeLimit', 'acceptedFormats'],
  site: ['site', 'folderPath', 'sizeLimit', 'acceptedFormats']
})

/**
 * @param {import('../../../lib/ui_framework/components/folder_picker_component.js').PickerFolder[]} folders
 * @param {string} path
 * @returns {import('../../../lib/ui_framework/components/folder_picker_component.js').PickerFolder | undefined} the folder at that path, at
 *   any depth of what is listed
 */
const folderAt = (folders, path) => folders
  .map(folder => folder.path === path ? folder : folderAt(folder.children ?? [], path))
  .find(Boolean)

/**
 * The words the editor shows, translated by the view (CU-1).
 *
 * @typedef {object} ConfigurationEditorWords
 * @property {{ label: string, caption: string, placeholder: string }} site the Site field
 * @property {{ label: string, hint: string, treeLabel: string, loadingText: string }} folder the Folder field
 * @property {{ label: string, noLimit: string, unit: string, inputLabel: string }} sizeLimit the Size limit row,
 *   and the number field's name
 * @property {{ label: string } & Record<string, string>} formats the Formats row, and each supported format's name
 *   by its key (`pdf`, `epub`)
 * @property {{ save: string, cancel: string, delete: string }} buttons
 * @property {Record<string, unknown>} [errors] the message for each rule the configuration may break, keyed by the
 *   rule's name (`siteIsAHostName`, `siteIsUnique`, `required`, …): words, or a template such as siteIsUnique's with
 *   its "Edit it" link (Cp05)
 */

/**
 * What the user typed that the configuration can't hold yet, as typed.
 *
 * @typedef {object} ConfigurationEditorDraft
 * @property {string} [site] the Site field's text, before the model normalises it
 * @property {string} [sizeLimit] the number field's text, such as `abc`, `0` or an empty field
 */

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
 * `ConfigurationEditor.optionsFor(configuration, { words, draft, folders })`
 * gives the options for a DownloadConfiguration: the model drives the
 * fields and their messages, and the view passes the words, what the user
 * is still typing and the folders it listed. The field shows megabytes and
 * the model holds bytes: `optionsFor` converts, 1 MB being 1,000,000 bytes.
 *
 * It is a real `<form>`: Save, or Enter in the Site field, submits it, and
 * `save` runs without the page navigating. On saving, the fields count as
 * touched, so the message the view passes for a field left wrong shows.
 * The size's message and the Formats group's show as soon as the view
 * passes them: the view decides when.
 *
 * @example
 * // from the model, after a failed save
 * ConfigurationEditor.render(ConfigurationEditor.optionsFor(this.configuration, {
 *   words: { site: { label: 'Site', … }, …, errors: { sizeLimitIsPositive: 'Enter a size above 0 MB.', … } },
 *   draft: { sizeLimit: '0' },
 *   folders: this.folders
 * }))
 *
 * @example
 * // the same options, passed directly: a saved site with a size limit that is wrong (Cp07)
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
export class ConfigurationEditorComponent extends BaseComponent {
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
    this.rendersOne('site', { component: FormControlComponent })
    this.rendersOne('folder', { component: FormControlComponent, required: true })
    // completed by the template with the Size limit label, which names the switch
    this.rendersOne('sizeLimit', { component: ToggleComponent, required: true })
    this.rendersOne('sizeLimitInput', { component: TextInputComponent })
    this.rendersOne('sizeLimitValidation', { component: InlineMessageComponent })
    // completed by the template with the Formats label, which names the group
    this.rendersOne('formats', { component: CheckboxGroupComponent, required: true })
    this.rendersOne('submit', { component: ButtonComponent, required: true })
    this.rendersOne('cancel', { component: ButtonComponent, required: true })
    this.rendersOne('delete', { component: ButtonComponent })
    this.actions({ save: 'submit' })

    this.validates('wordsMustBeGiven', 'siteNeedsItsSiteField', 'defaultHasNoSiteField', 'defaultHasNoDelete',
      'sizeLimitedNeedsItsInput')
  }

  /**
   * The editor's options for a DownloadConfiguration. The model drives the
   * fields: its kind picks the variant, and its site, folder, size limit (in
   * megabytes, none when `null`) and formats (every supported one when
   * `null`) fill them; a saved site gets Delete. Its errors, after a failed
   * `save()` or `validate()`, drive the messages: each field with one is
   * invalid and shows the words of its first. Errors about the kind, the
   * whole configuration or, on the default, a site have no field here.
   * Whether Save is inactive stays the view's. What the user typed that the model can't hold yet stays the view's,
   * in `draft`, and wins over the model for its field.
   *
   * The Site and Folder messages still wait for the field to be touched, or
   * for a save, as the editor's own do. The folder picker lists `folders`,
   * which the view lists from the reMarkable: neither the model nor words.
   * The folder at the configuration's path is marked once it is listed.
   *
   * A view that keeps a refused save's errors apart from the model, as a
   * page keeps its state in values, passes them as `errors`: they win over
   * the model's.
   *
   * @param {import('../../models/download_configuration.js').DownloadConfiguration} configuration
   * @param {object} options
   * @param {ConfigurationEditorWords} options.words
   * @param {ConfigurationEditorDraft} [options.draft]
   * @param {import('../../../lib/ui_framework/components/folder_picker_component.js').PickerFolder[]} options.folders the folder picker's
   *   folders, from the top level
   * @param {Array<{ field: string | null, rule: string }>} [options.errors] the rules the configuration broke; its own
   *   `errors` unless given
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} the editor's
   *   options, to which the view adds its id, its title's id, its actions, whether the folders are loading and
   *   whether Save is inactive
   * @throws {ArgumentError} when the configuration breaks a rule the words have no message for
   */
  static optionsFor (configuration, { words, draft = {}, folders, errors = configuration.errors }) {
    const messages = ConfigurationEditorComponent.#messagesFor(configuration.kind, errors, words.errors ?? {})
    const message = attribute => messages.has(attribute)
      ? { variant: 'danger', slots: { default: messages.get(attribute) } }
      : null
    const site = configuration.kind === 'site'
    const sizeLimit = draft.sizeLimit ?? ConfigurationEditorComponent.#megabytesIn(configuration.sizeLimit)
    const sizeLimited = sizeLimit !== null
    const acceptedFormats = configuration.acceptedFormats ?? SUPPORTED_FORMATS
    // the model's draft: never saved, unlike the view's draft of what the user typed
    const saved = !configuration.draft
    const folderPath = configuration.folderPath ?? ''

    return {
      kind: configuration.kind,
      sizeLimited,
      values: {
        sizeLimitLabel: words.sizeLimit.label,
        noLimitText: words.sizeLimit.noLimit,
        unitText: words.sizeLimit.unit,
        formatsLabel: words.formats.label
      },
      slots: {
        site: site
          ? {
              invalid: messages.has('site'),
              slots: {
                label: words.site.label,
                caption: words.site.caption,
                textInput: { size: 'small', values: { value: draft.site ?? configuration.site ?? '', placeholder: words.site.placeholder } },
                validation: message('site')
              }
            }
          : null,
        folder: {
          invalid: messages.has('folderPath'),
          slots: {
            label: words.folder.label,
            folderPicker: {
              values: {
                path: folderPath,
                selectedId: folderAt(folders, folderPath)?.id ?? '',
                treeLabel: words.folder.treeLabel,
                loadingText: words.folder.loadingText
              },
              props: { folders },
              slots: { hint: words.folder.hint }
            },
            validation: message('folderPath')
          }
        },
        sizeLimit: { values: { checked: sizeLimited } },
        sizeLimitInput: sizeLimited
          ? { invalid: messages.has('sizeLimit'), values: { value: sizeLimit, label: words.sizeLimit.inputLabel, inputmode: 'numeric' } }
          : null,
        sizeLimitValidation: sizeLimited ? message('sizeLimit') : null,
        formats: {
          slots: {
            checkboxes: SUPPORTED_FORMATS.map(format => ({
              invalid: messages.has('acceptedFormats'),
              values: { checked: acceptedFormats.includes(format), value: format },
              slots: { default: words.formats[format] }
            })),
            validation: message('acceptedFormats')
          }
        },
        submit: { slots: { default: words.buttons.save } },
        cancel: { slots: { default: words.buttons.cancel } },
        delete: site && saved
          ? { slots: { default: words.buttons.delete, leadingVisual: { values: { name: 'trash' } } } }
          : null
      }
    }
  }

  /**
   * @param {number | null} bytes
   * @returns {string | null} the size in megabytes, as the number field shows it; `null` for no limit
   */
  static #megabytesIn (bytes) {
    return bytes === null ? null : String(bytes / BYTES_IN_A_MEGABYTE)
  }

  /**
   * @param {string} kind the configuration's
   * @param {Array<{ field: string | null, rule: string }>} errors the rules it broke
   * @param {Record<string, unknown>} errorWords each rule's message, by the rule's name
   * @returns {Map<string, unknown>} the message each edited attribute shows: its first error's
   * @throws {ArgumentError} when an error the editor shows has no words
   */
  static #messagesFor (kind, errors, errorWords) {
    const edited = EDITED_ATTRIBUTES[kind] ?? []
    const shown = errors.filter(({ field }) => edited.includes(field))
    ConfigurationEditorComponent.#validateEveryRuleShownHasItsWords(shown, errorWords)
    // reversed, so the first error of each attribute is the one the Map keeps
    return new Map(shown.map(({ field, rule }) => [field, errorWords[rule]]).reverse())
  }

  /**
   * No error is ever shown without a message.
   *
   * @param {Array<{ field: string | null, rule: string }>} errors the errors the editor shows
   * @param {Record<string, unknown>} errorWords
   * @throws {ArgumentError}
   */
  static #validateEveryRuleShownHasItsWords (errors, errorWords) {
    const unworded = errors.find(({ rule }) => !Object.hasOwn(errorWords, rule))
    if (unworded !== undefined) {
      throw new ArgumentError({
        message: `ConfigurationEditor: no words for the rule ${describe(unworded.rule)} on ${describe(unworded.field)}`,
        rule: unworded.rule,
        field: unworded.field
      })
    }
  }

  /**
   * The editor draws the Size limit and Formats labels, "No limit" and the
   * unit itself: the caller gives their words.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static wordsMustBeGiven ({ sizeLimitLabel, noLimitText, unitText, formatsLabel }) {
    return [sizeLimitLabel, noLimitText, unitText, formatsLabel].every(Boolean)
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a site's configuration has its Site field
   */
  static siteNeedsItsSiteField ({ kind, slots }) {
    return kind !== 'site' || slots.site.hasContent
  }

  /**
   * The default applies to every website, so it has none to edit.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static defaultHasNoSiteField ({ kind, slots }) {
    return kind !== 'default' || !slots.site.hasContent
  }

  /**
   * There is always a default configuration: it can't be deleted.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static defaultHasNoDelete ({ kind, slots }) {
    return kind !== 'default' || !slots.delete.hasContent
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a size limit has its number field
   */
  static sizeLimitedNeedsItsInput ({ sizeLimited, slots }) {
    return !sizeLimited || slots.sizeLimitInput.hasContent
  }

  /**
   * The fields (Site, Folder, Size limit, Formats), then the buttons.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const sizeLimitLabelId = `${this.id}-size-limit-label`
    const formatsLabelId = `${this.id}-formats-label`
    // rendered whatever the editor's values, so render() validates the caller's switch and group (see "Slots" in docs/design/components.md)
    const sizeLimit = this.slots.sizeLimit.render({ aria: { labelledby: sizeLimitLabelId } })
    const formats = this.slots.formats.render({ direction: 'horizontal', aria: { labelledby: formatsLabelId } })

    const touched = this.submissions > 0
    // a field the view marks touched itself stays so until the form is saved
    const field = (slot, name) => slot.render({ id: `${this.id}-${name}`, layout: 'horizontal', labelWidth: 'wide', values: touched ? { touched } : {} })
    const label = (id, words, classes = '') => TextComponent.render({ id, font: 'ui', weight: 'semibold', size: 'small', tone: 'muted', classes, slots: { default: words } })
    const row = this.htmlTag('div', { classes: ROW, data: { layout: 'horizontal' } })

    const buttons = html`
      ${this.slots.submit.render({ variant: 'primary', size: 'small', attributes: { type: 'submit' } })}
      ${this.slots.cancel.render({ variant: 'invisible', size: 'small' })}
      ${this.slots.delete.render({ variant: 'invisible', size: 'small', classes: AT_THE_END })}`
    return html`
      ${this.htmlTag('div', { classes: FIELDS }).render(html`
        ${this.slots.site.hasContent ? field(this.slots.site, 'site') : nothing}
        ${field(this.slots.folder, 'folder')}
        ${row.render(html`${label(sizeLimitLabelId, this.sizeLimitLabel)}${ConfigurationEditorComponent.sizeLimitFor(this, sizeLimit)}`)}
        ${row.render(html`${label(formatsLabelId, this.formatsLabel, ON_THE_FIRST_LINE)}${formats}`)}`)}
      ${this.htmlTag('div', { classes: BUTTONS }).render(buttons)}`
  }

  /**
   * The Size limit's second column: the switch, then "No limit", or the
   * number field and the unit with the size's message under them.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} editor
   * @param {unknown} sizeLimit the switch, completed
   * @returns {import('lit-html').TemplateResult}
   */
  static sizeLimitFor (editor, sizeLimit) {
    const words = (text) => TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', slots: { default: text } })
    if (!editor.sizeLimited) return html`<div class=${SIZE_LIMIT}>${sizeLimit}${words(editor.noLimitText)}</div>`

    const messageId = `${editor.id}-size-limit-validation`
    const message = editor.slots.sizeLimitValidation
    const input = editor.slots.sizeLimitInput.render({
      size: 'small',
      classes: SIZE_LIMIT_INPUT,
      values: { describedby: message.hasContent ? messageId : '' }
    })
    return html`
      <div class=${SIZE_LIMIT}>${sizeLimit}<div class=${SIZE_LIMIT_FIELD}>${input}${words(editor.unitText)}</div></div>
      ${message.render({ id: messageId, classes: UNDER_THE_FIELD })}`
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
