import { BaseComponent, html, nothing, StimulusValueTypes } from '../index.js'
import { ButtonComponent } from './button_component.js'
import { HeadingComponent } from './heading_component.js'
import { IconButtonComponent } from './icon_button_component.js'
import { TextComponent } from './text_component.js'
import { FOCUSABLE } from './tooltip_component.js'

/**
 * A modal window that asks for one decision or a few fields, then gets out
 * of the way: a native `<dialog>` opened with `showModal()`, so the browser
 * puts it in the top layer over the backdrop, makes the page behind it
 * inert and closes it on Escape. A header (the ink rule, a heading, an
 * optional subtitle and close button), an optional body, and a footer of one
 * to three buttons in reading order, the safe one first and the acting one
 * last.
 *
 * It opens centred over its container, the nearest element that names
 * itself the anchor `--yo-dialog-container` (a surface's frame does), and
 * its backdrop covers only that container; with none, over the viewport.
 * Either way it is modal: nothing outside it can be clicked or focused.
 *
 * The parent renders it all the time and opens it with the `open` value.
 * Focus moves in (an `autofocus` element, else the first focusable element
 * in the body, else the first footer button) and goes back to the element
 * that had it once the dialog closes. However it closed, Escape, the close
 * button or `open: false`, the `close` action runs: the caller sets its own
 * value back to `false` there, or passing `true` again would not open it.
 * Footer buttons never close it on their own. The dialog gives focus back
 * once it has closed, so a caller that moves focus elsewhere (the row a
 * batch removed is gone) does it in `close`, not in a button's `press`.
 *
 * @example
 * Dialog.render({
 *   size: 'small',
 *   values: { open: this.renaming },
 *   slots: {
 *     heading: 'Rename document',
 *     subtitle: 'The name changes on your reMarkable too.',
 *     default: nameField,
 *     buttons: [
 *       { slots: { default: 'Cancel' }, actions: { press: this.boundMethodToChildComponent('stopRenaming') } },
 *       { variant: 'primary', slots: { default: 'Rename' }, actions: { press: this.boundMethodToChildComponent('rename') } }
 *     ]
 *   },
 *   actions: { close: this.boundMethodToChildComponent('stopRenaming') }
 * })
 */
export class DialogComponent extends BaseComponent {
  static {
    this.defaultTag('dialog', { allowed: ['dialog'] })
    // The browser hides a closed dialog with display: none; `open:` keeps flex for the open one only.
    // It and its backdrop take the container's edges (the viewport's without one), where m-auto centres it.
    this.classes('tw:open:flex tw:flex-col tw:m-auto tw:p-0 ' +
      'tw:[position-anchor:--yo-dialog-container] tw:top-[anchor(top,0)] tw:right-[anchor(right,0)] ' +
      'tw:bottom-[anchor(bottom,0)] tw:left-[anchor(left,0)] ' +
      'tw:max-w-[calc(anchor-size(width,100vw)_-_32px)] tw:max-h-[calc(anchor-size(height,100vh)_-_32px)] ' +
      'tw:bg-surface tw:text-ink tw:border tw:border-edge tw:shadow-hard ' +
      'tw:backdrop:[position-anchor:--yo-dialog-container] tw:backdrop:top-[anchor(top,0)] ' +
      'tw:backdrop:right-[anchor(right,0)] tw:backdrop:bottom-[anchor(bottom,0)] tw:backdrop:left-[anchor(left,0)] ' +
      'tw:backdrop:bg-backdrop')
    this.variants('size', { small: 'tw:w-[400px]', medium: 'tw:w-[560px]', large: 'tw:w-[800px]' }, { default: 'medium' })
    this.value('open', StimulusValueTypes.Boolean)
    this.value('closeLabel', StimulusValueTypes.String, { default: '' })
    this.rendersOne('heading', { required: true })
    this.rendersOne('subtitle')
    this.rendersOne('default')
    this.rendersMany('buttons', { component: ButtonComponent, required: true })
    this.target('body')
    this.target('footer')
    // Named by its heading and described by its subtitle, both built from the element's id.
    this.aria({
      modal: true,
      labelledby: ({ id }) => `${id}-heading`,
      describedby: ({ id, slots }) => (slots.subtitle.hasContent ? `${id}-subtitle` : null)
    })
    this.actions({ close: 'close' })

    this.validates('buttonsCannotBeMoreThanThree')
  }

  /** @type {Element | null} the element that had focus when the dialog opened, focused again when it closes */
  #opener = null

  /**
   * A dialog asks for one decision: a safe way out, perhaps a second
   * choice, and the acting button.
   *
   * @param {import('../component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static buttonsCannotBeMoreThanThree ({ slots }) {
    return slots.buttons.length <= 3
  }

  static template () {
    // The body has an id, so a dialog built on this one can be described by it.
    const body = this.slots.default.hasContent && this.htmlTag('div', {
      id: `${this.id}-body`,
      classes: 'tw:flex tw:flex-col tw:gap-4 tw:px-6 tw:pb-5 tw:min-h-0 tw:overflow-y-auto',
      stimulus: [this.stimulus.target('body')]
    })
    const footer = this.htmlTag('div', {
      classes: 'tw:flex tw:items-center tw:justify-end tw:gap-3 tw:px-6 tw:py-4 tw:bg-page tw:border-t tw:border-line',
      stimulus: [this.stimulus.target('footer')]
    })
    // A heading naming a document wraps rather than clamps: a heading can't offer the full text in a tooltip.
    // The buttons have no state of their own, so lit reusing them by position needs no repeat().
    return html`
      <div class="tw:flex tw:items-start tw:justify-between tw:gap-4 tw:px-6 tw:pt-5 tw:pb-3 tw:border-t-2 tw:border-edge">
        <div class="tw:flex tw:flex-col tw:gap-1 tw:min-w-0">
          ${HeadingComponent.render({ tag: 'h2', size: 'small', id: `${this.id}-heading`, classes: 'tw:wrap-break-word', slots: { default: this.slots.heading.render() } })}
          ${this.slots.subtitle.hasContent
            ? TextComponent.render({ tag: 'p', size: 'small', tone: 'muted', id: `${this.id}-subtitle`, slots: { default: this.slots.subtitle.render() } })
            : nothing}
        </div>
        ${this.closeLabel
          ? IconButtonComponent.render({
            variant: 'invisible',
            size: 'small',
            values: { label: this.closeLabel },
            slots: { icon: { values: { name: 'x' } } },
            actions: { press: this.boundMethodToChildComponent('dismiss') }
          })
          : nothing}
      </div>
      ${body ? body.render(this.slots.default.render()) : nothing}
      ${footer.render(this.slots.buttons.map(button => button.render()))}`
  }

  /**
   * Opens the dialog as a modal and moves focus in, or closes it. The
   * dialog's `open` attribute is only ever written by `showModal()` and
   * `close()`.
   *
   * @param {boolean} open
   */
  openValueChanged (open) {
    if (open && !this.element.open) {
      this.#opener = document.activeElement
      this.element.showModal()
      this.#focusFirst()
    }
    if (!open && this.element.open) this.element.close()
  }

  /**
   * The close action's own method, before the caller's: however the dialog
   * closed, it is no longer open, and focus goes back where it was, unless
   * that element is gone (the caller moves focus then).
   */
  close () {
    this.openValue = false
    if (this.#opener?.isConnected) this.#opener.focus()
    this.#opener = null
  }

  /** The close button's press: closes the dialog, as Escape does. */
  dismiss () {
    this.element.close()
  }

  /**
   * Focus starts on an element the caller marked with `autofocus`, else in
   * the body, so typing in a field can start at once, else on the safe
   * button. Never on the close button.
   */
  #focusFirst () {
    const first = this.element.querySelector('[autofocus]') ??
      (this.hasBodyTarget ? this.bodyTarget.querySelector(FOCUSABLE) : null) ??
      this.footerTarget.firstElementChild
    first?.focus()
  }
}
