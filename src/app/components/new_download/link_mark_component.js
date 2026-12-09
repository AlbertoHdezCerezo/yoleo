import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'

/**
 * Button's look the mark replaces: its default size, its interface font, its
 * press onto a shadow the mark doesn't have, its 1px focus edge and the
 * primary variant's focus shadow, all drawn for a button in YoLeo's own pages.
 */
const BUTTON_LOOK_REPLACED = {
  [BUTTON_SIZES.medium]: false,
  'tw:font-ui': false,
  'tw:not-data-[inactive=true]:active:translate-x-0.5 tw:not-data-[inactive=true]:active:translate-y-0.5': false,
  'tw:focus-visible:outline tw:not-data-[variant=danger]:focus-visible:outline-edge tw:focus-visible:outline-offset-0': false,
  'tw:not-data-[inactive=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--yo-on-ink),4px_4px_0_var(--yo-shadow)]': false
}

/**
 * Every property the mark relies on, set on the button itself, so a web
 * page's text styles never change it. It floats at the end corner of the
 * link (top-right in left-to-right text), 2px after its last letter and
 * resting on the top of the line's text, so it never covers the link and
 * never moves the page's text. At rest a 6px ink square, the "Y" with no
 * size, and no hit area, so the text around it stays clickable. The border
 * is the square's edge in forced colours, where the fill disappears. It
 * grows into the "Y" button and back smoothly, from the same corner, unless
 * the user asks for reduced motion.
 */
const MARK_AT_REST = 'tw:absolute tw:z-10 tw:start-0.5 tw:bottom-full tw:m-0 ' +
  'tw:box-border tw:size-1.5 tw:min-w-0 tw:min-h-0 tw:max-w-none tw:p-0 ' +
  'tw:transition-[width,height,font-size] tw:duration-150 tw:ease-out tw:motion-reduce:transition-none ' +
  'tw:font-content tw:text-[0px] tw:leading-none tw:tracking-normal tw:normal-case tw:not-italic ' +
  'tw:rounded-none tw:shadow-none ' +
  'tw:focus-visible:outline-2 tw:focus-visible:outline-ink tw:focus-visible:outline-offset-2 ' +
  "tw:after:content-[''] tw:after:hidden tw:after:absolute tw:after:-bottom-1 tw:after:-start-1 tw:after:size-6"

/**
 * The 18px "Y" button, grown up and away from the link from the same corner,
 * with its 24px hit area (WCAG 2.2's target size): while the pointer is on
 * its link (data-pointed) or on the mark, while it has keyboard focus, and
 * while its card is open (data-expanded). The hit area reaches back over
 * the link's corner, so the pointer moves from the link onto the mark
 * without leaving both. The four conditions set the same values, so any of
 * them together agree.
 */
const MARK_AWAKE = 'tw:group-data-[pointed=true]:size-4.5 tw:group-data-[pointed=true]:text-[10px] ' +
  'tw:group-data-[pointed=true]:after:block ' +
  'tw:group-data-[expanded=true]:size-4.5 tw:group-data-[expanded=true]:text-[10px] ' +
  'tw:group-data-[expanded=true]:after:block ' +
  'tw:hover:size-4.5 tw:hover:text-[10px] tw:hover:after:block ' +
  'tw:focus-visible:size-4.5 tw:focus-visible:text-[10px] tw:focus-visible:after:block'

/** The letter the awake mark shows; its name is the label. */
const MARK_LETTER = 'Y'

/**
 * The mark YoLeo draws after each document link on a web page, once the
 * user lets it find links on pages (PR-8): a 6px ink square at rest, and an
 * 18px ink button with a "Y" while the pointer is on its link, while it has
 * keyboard focus and while its card is open. Pressing it asks for the
 * download card (`open`).
 *
 * It is one button in every state, so Tab reaches it right after its link.
 * The view places it right after its link: it floats at the link's end
 * corner and takes no room in the line, so the page's text never moves. Like
 * any floating box, it can overflow a container it sits at the edge of
 * (adding a scrollbar, or cut off by `overflow: hidden`); keeping it in view
 * there is the widget view's. It sets every property it relies on and
 * inherits none, so the page's text styles never change it. Its colours are
 * YoLeo's tokens, so it needs YoLeo's theme and stylesheet around it;
 * putting them there is the widget view's.
 *
 * It takes no link, title or address: values are written into the DOM,
 * which the page can read. The view keeps which link each mark belongs to,
 * sets `pointed` when the pointer is on that link, opens the card, and gives
 * focus back to the mark (`#<id>-button`) when the card closes.
 *
 * @example
 * NewDownload.LinkMark.render({
 *   pointed: this.pointerIsOnTheLink,
 *   expanded: this.cardIsOpen,
 *   values: { label: 'Send to reMarkable with YoLeo' },
 *   actions: { open: this.boundMethodToChildComponent('openCard') }
 * })
 */
export class LinkMarkComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    // An empty inline box in the page's own font, so its top is the top of the line's text: the button floats from it.
    this.classes('tw:group tw:relative tw:inline')
    // yes/no: each writes its data attribute, which the button's awake look reads
    this.variants('pointed', { false: '', true: '' }, { default: false })
    this.variants('expanded', { false: '', true: '' }, { default: false })
    this.value('label', StimulusValueTypes.String, { default: '' })
    this.actions({ open: 'yo-new-download--link-mark:open' })

    this.validates('labelMustBeGiven')
  }

  /**
   * A square alone is not a name.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  static template () {
    // The "Y" repeats nothing the name says, so screen readers skip it.
    return ButtonComponent.render({
      id: `${this.id}-button`,
      variant: 'primary',
      classes: [BUTTON_LOOK_REPLACED, MARK_AT_REST, MARK_AWAKE],
      aria: { label: this.label, haspopup: 'dialog', expanded: this.expanded },
      slots: { default: html`<span aria-hidden="true">${MARK_LETTER}</span>` },
      actions: { press: this.boundMethodToChildComponent('requestOpen') }
    })
  }

  /**
   * The button's press (a click, Enter or Space): fires LinkMark's own
   * `open` event, which the `open` action listens to.
   */
  requestOpen () {
    this.dispatch('open')
  }

  /** The open action's own method, before the caller's: nothing to do, the view opens the card. */
  open () {}
}
