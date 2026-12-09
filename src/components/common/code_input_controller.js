import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/** The pairing code's length: 8 characters, read as two halves of 4 (glossary, "Pairing code"). */
const CODE_LENGTH = 8
const HALF = CODE_LENGTH / 2

/** `PointerEvent#button` for the main button: a left click, a touch or a pen. */
const PRIMARY_BUTTON = 0

/** What a code never holds: spaces, hyphens and every other symbol. */
const NOT_IN_A_CODE = /[^A-Za-z0-9]/g

/** Where each key that moves the caret puts it, without Shift. */
const CARET_MOVES = {
  ArrowLeft: ({ start, end }) => (start === end ? Math.max(start - 1, 0) : start),
  ArrowRight: ({ start, end, length }) => (start === end ? Math.min(end + 1, length) : end),
  ArrowUp: () => 0,
  ArrowDown: ({ length }) => length,
  Home: () => 0,
  End: ({ length }) => length
}

/** With a modifier, an arrow jumps as by word or by line: a code is one word, so to its start or end. */
const JUMPS = { ArrowLeft: 'Home', ArrowRight: 'End' }

/**
 * Where a box's letter goes. A static template: lit renders it once and never
 * touches what the live component writes inside it, while the box keeps the
 * markers lit needs to render it again.
 */
const LETTER = html`<span></span>`

/** The line between the two halves: it splits the code for reading, and is not read aloud. */
const SEPARATOR = html`<span class="tw:w-3 tw:h-px tw:bg-ink-muted" aria-hidden="true"></span>`

// Every box: one string. Its look sits behind the element's data-inactive, data-invalid and data-focused (through
// the group) and its own data-selected and data-active; where two states set one property they exclude each other.
// The input above takes the pointer, so a right-click opens the field's own menu, with Paste.
const BOX = 'tw:flex tw:items-center tw:justify-center tw:w-10 tw:h-12 tw:border ' +
  'tw:font-ui tw:text-xl tw:font-semibold tw:uppercase tw:select-none tw:pointer-events-none ' +
  'tw:bg-surface tw:text-ink tw:border-edge tw:outline-offset-0 tw:outline-edge ' +
  // inside the selection: the sunk fill
  'tw:group-data-[inactive=false]/code-input:data-[selected=true]:bg-sunk ' +
  // the active box while the input has focus: the focus outline
  'tw:group-data-[focused=true]/code-input:data-[active=true]:outline ' +
  // invalid: every edge red, and the outline red (an inactive code takes the inactive look)
  'tw:group-data-[inactive=false]/code-input:group-data-[invalid=true]/code-input:border-danger ' +
  'tw:group-data-[invalid=true]/code-input:outline-danger ' +
  // inactive: the inactive input's look
  'tw:group-data-[inactive=true]/code-input:bg-page tw:group-data-[inactive=true]/code-input:text-hint ' +
  'tw:group-data-[inactive=true]/code-input:border-line'

/**
 * The pairing code field (UC1): one real `<input>`, drawn as eight boxes in
 * two halves of four. Typing fills the next box, Backspace empties the one
 * before, pasting or autofill fills them all. It keeps letters and digits
 * only, at most eight, so the caller's `input` action always reads a clean
 * code from `event.target.value`.
 *
 * The code is a secret (SE-5): it is never a value or a data attribute. The
 * template draws empty boxes and the live component writes the letters into
 * them; the values it keeps are positions only.
 *
 * @example
 * CodeInput.render({
 *   inactive: this.connecting,
 *   invalid: Boolean(this.failure),
 *   values: { inputId: `${this.id}-code`, describedby: `${this.id}-caption` },
 *   actions: { input: this.boundMethodToChildComponent('codeChanged') }
 * })
 */
export class CodeInputController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:group/code-input tw:relative tw:inline-flex tw:items-center tw:gap-2')
    // the look goes on the boxes, behind these data attributes (BOX)
    this.variants('inactive', { false: '', true: '' }, { default: false })
    this.variants('invalid', { false: '', true: '' }, { default: false })
    // set by the component itself, on focus and when focus leaves
    this.variants('focused', { false: '', true: '' }, { default: false })
    this.value('required', StimulusValueTypes.Boolean)
    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('inputId', StimulusValueTypes.String, { default: '' })
    this.value('describedby', StimulusValueTypes.String, { default: '' })
    // positions only, never the letters
    this.value('caret', StimulusValueTypes.Number, { default: 0 })
    this.value('selectionEnd', StimulusValueTypes.Number, { default: 0 })
    this.target('input')
    this.target('box')
    this.actions({ input: 'input', change: 'change', leave: 'focusout' })

    this.validates('mustHaveALabelOrAnInputId')
  }

  /**
   * Named by its own `label`, or by a `<label for>` pointing at `inputId`
   * (FormControl, #71).
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveALabelOrAnInputId ({ label, inputId }) {
    return Boolean(label || inputId)
  }

  static template () {
    const active = Math.min(this.caret, CODE_LENGTH - 1)
    const box = (index) => this.htmlTag('span', {
      aria: { hidden: true },
      data: { selected: index >= this.caret && index < this.selectionEnd, active: index === active },
      classes: BOX,
      stimulus: [this.stimulus.target('box')]
    }).render(LETTER)
    const input = this.htmlTag('input', {
      id: this.inputId || null,
      attributes: {
        type: 'text',
        autocomplete: 'one-time-code',
        autocapitalize: 'characters',
        autocorrect: 'off',
        spellcheck: 'false',
        readonly: this.inactive
      },
      aria: {
        label: this.label || null,
        invalid: this.invalid || null,
        disabled: this.inactive || null,
        required: this.required || null,
        describedby: this.describedby || null
      },
      // over the boxes, invisible: it takes the focus, the pointer and the text, and the boxes draw it
      classes: 'tw:absolute tw:inset-0 tw:z-10 tw:size-full tw:m-0 tw:p-0 tw:border-0 tw:opacity-0 ' +
        'tw:caret-transparent tw:cursor-text tw:aria-disabled:cursor-not-allowed',
      stimulus: [
        this.stimulus.target('input'),
        this.stimulus.action('keydown', 'move'),
        this.stimulus.action('select', 'follow'),
        this.stimulus.action('selectionchange', 'follow'),
        this.stimulus.action('focus', 'showFocus'),
        this.stimulus.action('pointerdown', 'pick')
      ]
    })
    const boxes = Array.from({ length: CODE_LENGTH }, (_, index) => box(index))
    return html`${input.render()}${boxes.slice(0, HALF)}${SEPARATOR}${boxes.slice(HALF)}`
  }

  /**
   * The `input` action's own method, run before the caller's: keeps letters
   * and digits, at most eight, then draws them. A letter typed inside a full
   * code replaces the one after the caret; at its end, it is dropped.
   *
   * @param {InputEvent} event
   */
  input (event) {
    const field = this.inputTarget
    const before = clean(field.value.slice(0, field.selectionStart))
    const following = clean(field.value.slice(field.selectionStart))
    const overflow = Math.max(before.length + following.length - CODE_LENGTH, 0)
    const after = event.inputType === 'insertText' ? following.slice(overflow) : following
    const code = (before + after).slice(0, CODE_LENGTH)
    if (code !== field.value) {
      const caret = Math.min(before.length, CODE_LENGTH)
      field.value = code
      field.setSelectionRange(caret, caret)
    }
    this.#draw()
    this.follow()
  }

  /** The `change` action's own method: nothing to do before the caller's. */
  change () {}

  /** The `leave` action's own method: the active box loses its focus edge. */
  leave () {
    this.focusedValue = false
  }

  /** The input took focus: the active box shows the focus edge. */
  showFocus () {
    this.focusedValue = true
    this.follow()
  }

  /** The caret or the selection moved: the boxes follow them. */
  follow () {
    this.caretValue = this.inputTarget.selectionStart
    this.selectionEndValue = this.inputTarget.selectionEnd
  }

  /**
   * ← → Home End (and ↑ ↓) move the caret one box, or to the first or last;
   * with Shift, the browser extends the selection and `select` follows it.
   *
   * @param {KeyboardEvent} event
   */
  move (event) {
    const modified = event.altKey || event.ctrlKey || event.metaKey
    const caretMove = CARET_MOVES[(modified && JUMPS[event.key]) || event.key]
    if (!caretMove || event.shiftKey) return
    event.preventDefault()
    const { selectionStart: start, selectionEnd: end, value } = this.inputTarget
    const caret = caretMove({ start, end, length: value.length })
    this.inputTarget.setSelectionRange(caret, caret)
    this.follow()
  }

  /**
   * A press on a box puts the caret there and selects its letter, so typing
   * replaces it; on an empty box, the caret goes after the last letter. The
   * box is the one the press lands on, or the next one when it lands between
   * two. Other buttons keep the browser's behaviour (the menu with Paste).
   * Inactive, nothing changes.
   *
   * @param {PointerEvent} event
   */
  pick (event) {
    if (event.button !== PRIMARY_BUTTON) return
    event.preventDefault()
    if (this.inactiveValue) return
    const field = this.inputTarget
    const index = this.boxTargets.findIndex(box => event.clientX < box.getBoundingClientRect().right)
    field.focus()
    if (index >= 0 && index < field.value.length) field.setSelectionRange(index, index + 1)
    else field.setSelectionRange(field.value.length, field.value.length)
    this.follow()
  }

  /** Writes each letter into its box: the only place the code is shown. */
  #draw () {
    this.boxTargets.forEach((box, index) => { box.firstElementChild.textContent = this.inputTarget.value[index] ?? '' })
  }
}

/**
 * @param {string} text typed, pasted or autofilled
 * @returns {string} its letters and digits
 */
function clean (text) {
  return text.replace(NOT_IN_A_CODE, '')
}
