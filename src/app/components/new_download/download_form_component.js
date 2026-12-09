import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CheckboxGroupComponent } from '../../../lib/ui_framework/components/checkbox_group_component.js'
import { FormControlComponent } from '../../../lib/ui_framework/components/form_control_component.js'
import { InlineMessageComponent } from '../../../lib/ui_framework/components/inline_message_component.js'
import { DocumentPreviewComponent } from './document_preview_component.js'
import { DownloadChecksComponent } from './download_checks_component.js'
import { DownloadOutcomeComponent } from './download_outcome_component.js'

/** The DocumentPreviewComponent size each surface shows (#212). */
const PREVIEW_SIZES = { popup: 'medium', sidePanel: 'medium', manager: 'large', widget: 'small' }

/** The DownloadOutcomeComponent spacing each surface uses (#209): 16px between parts in the widget, as in the form. */
const OUTCOME_SPACINGS = { popup: 'roomy', sidePanel: 'roomy', manager: 'roomy', widget: 'compact' }

/** The phases that show the fields and the button. */
const FORM_PHASES = ['ready', 'starting']

const DOWNLOAD_ICON = { values: { name: 'download' } }

// Everything under the preview, behind the form's data-surface (its parent), each surface written out so two gaps
// never apply together: 28px between parts in the extension, 16px in the widget, and the Manager's 440px column (Mx04).
const BODY = 'tw:flex tw:min-w-0 tw:flex-col ' +
  'tw:[[data-surface=popup]>&]:gap-7 tw:[[data-surface=sidePanel]>&]:gap-7 ' +
  'tw:[[data-surface=manager]>&]:gap-7 tw:[[data-surface=manager]>&]:max-w-[440px] ' +
  'tw:[[data-surface=widget]>&]:gap-4'

/** Name, Folder and the flags, 8px apart. */
const FIELDS = 'tw:flex tw:min-w-0 tw:flex-col tw:gap-2'

/** The flags line up with the fields, after the 48px label column and its 8px gap: a box of their own, since the
 * group's fieldset sets its padding to 0. */
const FLAGS = 'tw:pl-14'

/** 4px more above the button in the extension's panels (the boards' pt-1); none in the widget's card. */
const SUBMIT = 'tw:[[data-surface=popup]>*>&]:mt-1 tw:[[data-surface=sidePanel]>*>&]:mt-1 tw:[[data-surface=manager]>*>&]:mt-1'

/**
 * The one form that sends a document, in New download (popup, side panel,
 * Manager) and the link widget. Top to bottom: what YoLeo read (the
 * preview), the Name and Folder fields, the two folder flags when the
 * chosen folder isn't the usual one, the things to check, the "not
 * connected" note, and the full-width button. Once the download has
 * started, the outcome takes the form's place.
 *
 * The form lays these out, switches between its phases and says when the
 * user sends it; what each part says, and whether it is valid, is the
 * view's. It sets the preview's size, the fields' ids and, while
 * `starting`, makes them inactive; it names the flags by the Folder field;
 * it gives the button its variant, width, icon and loading state; and in
 * the widget it makes the outcome compact. Each replaces what the caller
 * passes.
 *
 * It is a real `<form>`, named by the preview's title: the button, or Enter
 * in the Name field, sends it, and `send` runs without the page
 * navigating. On sending, the fields count as touched, so the message the
 * view passes for a field left wrong shows, and focus moves to that field
 * (Fn19). When the outcome replaces the form, focus left on nothing (it was
 * on the button, or a field, that went with the form) moves to the
 * outcome's follow button.
 *
 * @example
 * // New download in the popup (Fn04)
 * DownloadForm.render({
 *   phase: 'ready',
 *   slots: {
 *     preview: { values: { title, facts, site } },
 *     name: { layout: 'horizontal', labelWidth: 'narrow', invalid: !this.name, slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: this.name } }, validation: this.nameMessage } },
 *     folder: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Folder', folderPicker: { … } } },
 *     flags: this.folderIsUnusual ? { slots: { checkboxes: [ … ] } } : null,
 *     checks: this.checks.length ? { values: { label: 'Things to check' }, slots: { checks: this.checks } } : null,
 *     note: this.connected ? null : { variant: 'attention', slots: { default: 'Not connected to the reMarkable cloud: YoLeo sends it when it’s back.' } },
 *     submit: { values: { loadingAnnouncement: 'Starting the download' }, slots: { default: 'Download to reMarkable' } }
 *   },
 *   actions: { send: this.boundMethodToChildComponent('startDownload') }
 * })
 */
export class DownloadFormComponent extends BaseComponent {
  /** @type {boolean} whether Stimulus has connected it: before that, value callbacks report the starting values */
  #connected = false

  static {
    this.defaultTag('form', { allowed: ['form'] })
    this.classes('tw:flex tw:min-w-0 tw:flex-col')
    this.variants('surface', { popup: 'tw:gap-7', sidePanel: 'tw:gap-7', manager: 'tw:gap-7', widget: 'tw:gap-4' }, { default: 'popup' })
    // no look of their own: they choose the parts
    this.variants('phase', { reading: '', ready: '', starting: '', started: '' }, { default: 'ready' })
    this.variants('blocked', { false: '', true: '' }, { default: false })
    // set by the form itself: how often it was sent since the link was read, so the fields count as touched
    this.value('submissions', StimulusValueTypes.Number)
    this.rendersOne('preview', { component: DocumentPreviewComponent, required: true })
    this.rendersOne('name', { component: FormControlComponent })
    this.rendersOne('folder', { component: FormControlComponent })
    // completed by the template with the Folder field's label, which names the group
    this.rendersOne('flags', { component: CheckboxGroupComponent })
    this.rendersOne('checks', { component: DownloadChecksComponent })
    this.rendersOne('note', { component: InlineMessageComponent })
    this.rendersOne('submit', { component: ButtonComponent })
    this.rendersOne('outcome', { component: DownloadOutcomeComponent })
    this.aria({ labelledby: ({ id, phase }) => (FORM_PHASES.includes(phase) ? `${id}-preview-title` : null) })
    this.actions({ send: 'submit' })

    this.validates('readyNeedsItsFieldsAndButton', 'startingNeedsItsFieldsAndButton', 'startedNeedsTheOutcome')
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a ready form has its Name, Folder and button
   */
  static readyNeedsItsFieldsAndButton ({ phase, slots }) {
    return phase !== 'ready' || hasItsFieldsAndButton(slots)
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a starting form has its Name, Folder and button
   */
  static startingNeedsItsFieldsAndButton ({ phase, slots }) {
    return phase !== 'starting' || hasItsFieldsAndButton(slots)
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether a started form has the outcome to show
   */
  static startedNeedsTheOutcome ({ phase, slots }) {
    return phase !== 'started' || slots.outcome.hasContent
  }

  /**
   * While reading, the preview alone; ready or starting, the preview, then
   * the fields, the checks, the note and the button; started, the outcome.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const starting = this.phase === 'starting'
    // rendered whatever the phase, so render() validates the caller's flags (see "Slots" in docs/design/components.md)
    const flags = this.slots.flags.render({ inactive: starting, aria: { labelledby: `${this.id}-folder-label` } })
    if (this.phase === 'started') {
      return this.slots.outcome.render({ id: `${this.id}-outcome`, spacing: OUTCOME_SPACINGS[this.surface] })
    }

    const preview = this.slots.preview.render({ id: `${this.id}-preview`, size: PREVIEW_SIZES[this.surface], reading: this.phase === 'reading' })
    if (this.phase === 'reading') return preview

    const touched = this.submissions > 0
    // a field the view marks touched itself stays so until the form is sent
    const field = (slot, name) => slot.render({ id: `${this.id}-${name}`, inactive: starting, values: touched ? { touched } : {} })
    const submit = this.slots.submit.render({
      variant: this.blocked ? 'default' : 'primary',
      block: true,
      loading: starting,
      attributes: { type: 'submit' },
      classes: SUBMIT,
      slots: { leadingVisual: DOWNLOAD_ICON }
    })
    return html`
      ${preview}
      ${this.htmlTag('div', { classes: BODY }).render(html`
        ${this.htmlTag('div', { classes: FIELDS }).render(html`${field(this.slots.name, 'name')}${field(this.slots.folder, 'folder')}${this.slots.flags.hasContent ? this.htmlTag('div', { classes: FLAGS }).render(flags) : nothing}`)}
        ${this.slots.checks.render()}
        ${this.slots.note.render()}
        ${submit}`)}`
  }

  /** From now on, a new phase comes from the view. */
  connect () {
    this.#connected = true
  }

  /** Connected again, it reports its starting values first. */
  disconnect () {
    this.#connected = false
  }

  /**
   * The send action's own method, before the caller's: the page never
   * navigates, and the fields count as touched from now on.
   *
   * @param {SubmitEvent} event
   */
  send (event) {
    event.preventDefault()
    this.submissionsValue += 1
  }

  /**
   * Once the fields show their messages, focus moves to the first one the
   * view marked wrong (Fn19).
   *
   * @param {number} submissions
   */
  submissionsValueChanged (submissions) {
    if (submissions === 0) return
    const root = this.element.getRootNode()
    ;['name', 'folder']
      .map(name => root.getElementById(`${this.element.id}-${name}-input`))
      .find(control => control?.getAttribute('aria-invalid') === 'true')
      ?.focus()
  }

  /**
   * A new link is read: the fields start untouched. The outcome takes the
   * form's place: focus left on nothing, having gone with the form, moves
   * to the follow button.
   *
   * @param {string} phase
   */
  phaseValueChanged (phase) {
    if (phase === 'reading') this.submissionsValue = 0
    // a form that connects already started has taken no focus away
    if (phase !== 'started' || !this.#connected) return
    const focused = this.element.ownerDocument.activeElement
    if (focused && focused !== this.element.ownerDocument.body) return
    // the outcome's only button: the form can't give it an id without replacing the caller's follow options
    this.element.getRootNode().getElementById(`${this.element.id}-outcome`)?.querySelector('button')?.focus()
  }
}

/**
 * @param {Record<string, unknown>} slots the form's
 * @returns {boolean} whether the Name and Folder fields and the button are there
 */
function hasItsFieldsAndButton ({ name, folder, submit }) {
  return name.hasContent && folder.hasContent && submit.hasContent
}
