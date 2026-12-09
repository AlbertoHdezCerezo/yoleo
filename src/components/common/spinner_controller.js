import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * The round busy indicator: 10px in an icon's corner, where a status dot
 * goes, 16px next to words or inside a loading button, 24px for a whole
 * view. The arc follows the text colour, the rest of the ring is the
 * `track` token.
 *
 * Decorative by default: the words next to it say what is happening. With
 * `srText` it stands alone and is a polite status that screen readers
 * announce.
 *
 * The delay counts from when the spinner is added to the page: place it
 * when the wait starts rather than revealing one that is already there.
 *
 * @example
 * html`${SpinnerController.render()} <span>Reading the document…</span>`
 * Spinner.render({ size: 'large', values: { srText: 'Loading your documents' } })
 * Spinner.render({ size: 'small', classes: 'tw:absolute tw:-top-1 tw:-right-1.5' })   // on an icon's corner
 * Spinner.render({ delay: 'short' })   // appears only if the wait passes 300 ms
 */
export class SpinnerController extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    // A circle: the agreed exception to the square rule. Reduced motion
    // keeps it turning, slower, since a still ring no longer says "working".
    // Forced colours would paint the whole ring one colour and hide the turn,
    // so there the arc and the ring take two system colours.
    this.classes('tw:inline-block tw:shrink-0 tw:rounded-full tw:border-2 tw:border-track tw:border-t-current tw:animate-spin ' +
      'tw:motion-reduce:[animation-duration:3s] ' +
      'tw:forced-colors:forced-color-adjust-none tw:forced-colors:border-[color:GrayText] tw:forced-colors:border-t-[color:CanvasText]')
    this.variants('size', { small: 'tw:size-2.5', medium: 'tw:size-4', large: 'tw:size-6' }, { default: 'medium' })
    // CSS only: starts transparent (@starting-style); the transition delay shows it,
    // counted from when the spinner is added to the page.
    this.variants('delay', {
      none: '',
      short: 'tw:transition-opacity tw:duration-0 tw:delay-300 tw:starting:opacity-0',
      long: 'tw:transition-opacity tw:duration-0 tw:delay-1000 tw:starting:opacity-0'
    }, { default: 'none' })
    this.value('srText', StimulusValueTypes.String, { default: '' })
    this.attribute({ role: ({ srText }) => (announces(srText) ? 'status' : null) })
    this.aria({ hidden: ({ srText }) => (announces(srText) ? null : true) })
  }

  static template () {
    return announces(this.srText) ? html`<span class="tw:sr-only">${this.srText}</span>` : nothing
  }
}

/**
 * @param {string} srText
 * @returns {boolean} whether there are words to announce: blank text leaves the spinner decorative
 */
function announces (srText) {
  return srText.trim() !== ''
}
