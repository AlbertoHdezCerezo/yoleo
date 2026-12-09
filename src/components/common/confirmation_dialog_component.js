import { BaseComponent, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { DialogComponent } from './dialog_component.js'

/**
 * The small dialog every irreversible action opens first (R4). Its heading
 * is a question naming the action and what it acts on, its text says what
 * will be lost and whether it can be undone, and it has exactly two
 * buttons: the safe one, first and focused when it opens, and a danger
 * button that repeats the heading's verb.
 *
 * It renders a Dialog of its own, always small, as an `alertdialog` named by
 * the question and described by the subtitle and the body, with no close
 * button. Either button closes it; Escape counts as the safe one. Once it
 * has closed and focus is back on the trigger, it tells its caller the
 * answer: `confirm` or `cancel`, exactly one per opening, then `close`. The
 * caller sets its own value back to `false` in `close`, or passing `true`
 * again would not open it (see Dialog).
 *
 * The caller writes every word: the question, the consequence and both
 * labels.
 *
 * @example
 * ConfirmationDialog.render({
 *   values: { open: this.asking },
 *   slots: {
 *     heading: 'Remove 3 downloads from the list?',
 *     subtitle: 'The documents stay on your reMarkable; only YoLeo’s record of these downloads goes.',
 *     default: 'This can’t be undone.',
 *     cancelButton: 'Keep them',
 *     confirmButton: 'Remove 3'
 *   },
 *   actions: { confirm: this.boundMethodToChildComponent('remove'), close: this.boundMethodToChildComponent('stopAsking') }
 * })
 */
export class ConfirmationDialogComponent extends BaseComponent {
  static {
    // No box of its own: the <dialog> is the window.
    this.classes('tw:contents')
    this.value('open', StimulusValueTypes.Boolean)
    this.rendersOne('heading', { required: true })
    this.rendersOne('subtitle')
    this.rendersOne('default')
    // The labels: the component renders the Buttons, so their variant, order, focus and press are its own.
    this.rendersOne('cancelButton', { required: true })
    this.rendersOne('confirmButton', { required: true })
    this.actions({
      confirm: 'yo-common--confirmation-dialog:confirm',
      cancel: 'yo-common--confirmation-dialog:cancel',
      close: 'yo-common--confirmation-dialog:close'
    })
  }

  /** @type {'confirm' | null} the answer of the current opening, once the danger button is pressed */
  #answer = null

  static template () {
    const dialogId = `${this.id}-dialog`
    const subtitleId = this.slots.subtitle.hasContent && `${dialogId}-subtitle`
    const bodyId = this.slots.default.hasContent && `${dialogId}-body`
    return DialogComponent.render({
      id: dialogId,
      size: 'small',
      values: { open: this.open },
      attributes: { role: 'alertdialog' },
      // The consequence is read with the question.
      aria: { describedby: [subtitleId, bodyId].filter(Boolean).join(' ') || null },
      slots: {
        heading: this.slots.heading.render(),
        subtitle: this.slots.subtitle.render(),
        default: this.slots.default.render(),
        buttons: [
          {
            attributes: { autofocus: true },
            slots: { default: this.slots.cancelButton.render() },
            actions: { press: this.boundMethodToChildComponent('requestCancel') }
          },
          {
            variant: 'danger',
            slots: { default: this.slots.confirmButton.render() },
            actions: { press: this.boundMethodToChildComponent('requestConfirm') }
          }
        ]
      },
      actions: { close: this.boundMethodToChildComponent('closed') }
    })
  }

  /** The danger button's press: closes the dialog; `confirm` is dispatched once it has closed. */
  requestConfirm () {
    this.#answer = 'confirm'
    this.openValue = false
  }

  /** The safe button's press: closes the dialog; `cancel` is dispatched once it has closed. */
  requestCancel () {
    this.openValue = false
  }

  /**
   * Its Dialog closed, by a button or Escape, and Dialog's own close method
   * has given focus back: the answer, then `close`.
   */
  closed () {
    this.openValue = false
    this.dispatch(this.#answer ?? 'cancel')
    this.dispatch('close')
    this.#answer = null
  }

  /** The confirm action's own method, before the caller's: the dialog has already closed. */
  confirm () {}

  /** The cancel action's own method, before the caller's: the dialog has already closed. */
  cancel () {}

  /** The close action's own method, before the caller's: the dialog has already closed. */
  close () {}
}
