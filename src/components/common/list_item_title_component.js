import { html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { TextComponent } from './text_component.js'
import { TooltipComponent } from './tooltip_component.js'

/**
 * A ListItem's title: a Text (the font, size and weight its caller passes)
 * whose words are cut after two lines, that measures them and, once cut,
 * shows them in full in a Tooltip. The tooltip opens on hover, and on
 * keyboard focus of the title button around it in a row that opens; screen
 * readers already read the title in full, so nothing points at the bubble.
 * A `marker` word (e.g. "Unread") comes first for screen readers only.
 * Rendered by ListItem only, from its own options.
 *
 * The words are a block of its own, cut after two lines (the clamp's own
 * display, so no display class): it measures them, and their box, which
 * stops at the second line, is the tooltip's trigger, so the bubble opens
 * right next to what shows. Leave Text's `truncate` out: a second cut on
 * the title would fight the words'. Its id is the row's title id, which the
 * row's buttons point at.
 *
 * @example
 * // in ListItem's template
 * ListItemTitle.render({
 *   id: `${this.id}-title`,
 *   size: 'large',
 *   weight: this.marker ? 'semibold' : 'normal',
 *   values: { marker: this.marker },
 *   slots: { default: this.slots.default }
 * })
 */
export class ListItemTitleComponent extends TextComponent {
  static {
    this.classes('tw:block tw:min-w-0')
    this.value('marker', StimulusValueTypes.String, { default: '' })
    // set by the title itself: whether its words are cut, measured in the page
    this.value('truncated', StimulusValueTypes.Boolean, { default: false })
    this.target('words')
  }

  /**
   * The marker's word for screen readers, then the words, cut after two
   * lines: in a Tooltip showing them in full once they are cut.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const word = this.marker ? html`<span class="tw:sr-only">${this.marker} </span>` : nothing
    // breaks a single long word (a file name without spaces) instead of overflowing, as Text's twoLines does
    const words = this.htmlTag('span', {
      classes: 'tw:min-w-0 tw:line-clamp-2 tw:wrap-break-word',
      stimulus: [this.stimulus.target('words')]
    }).render(this.slots.default.render())
    // In a template of its own: the plain words and the tooltip's are built the same way, so lit would otherwise
    // reuse the words' element for the tooltip instead of replacing it.
    const title = this.truncated
      ? html`${TooltipComponent.render({ id: `${this.id}-tooltip`, values: { delay: 'medium' }, slots: { trigger: words, default: this.slots.default.render() } })}`
      : words
    return html`${word}${title}`
  }

  /** @type {ResizeObserver | undefined} tells it when its words' room changes */
  #resizes
  /** @type {number | undefined} the frame it measures its words on, after a change of room */
  #frame

  disconnect () {
    this.#resizes?.disconnect()
    this.#resizes = undefined
    window.cancelAnimationFrame(this.#frame)
  }

  // The words are measured when they are placed (again when the tooltip wraps them) and whenever their room changes.
  // After a change of room, on the next frame: wrapping them in the tooltip replaces them, which an observer can't
  // take in while it is still delivering ("ResizeObserver loop completed").
  wordsTargetConnected (words) {
    this.#resizes ??= new window.ResizeObserver(() => this.#measureSoon())
    this.#resizes.observe(words)
    this.#measure()
  }

  wordsTargetDisconnected (words) {
    this.#resizes?.unobserve(words)
  }

  #measureSoon () {
    window.cancelAnimationFrame(this.#frame)
    this.#frame = window.requestAnimationFrame(() => this.#measure())
  }

  #measure () {
    if (this.hasWordsTarget) this.truncatedValue = this.wordsTarget.scrollHeight > this.wordsTarget.clientHeight
  }
}
