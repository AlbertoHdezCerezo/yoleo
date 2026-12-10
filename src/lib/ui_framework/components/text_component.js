import { BaseComponent } from '../index.js'

/**
 * Any run of text: in the content font (Literata) for names, descriptions and
 * metadata values, or the interface font (Instrument Sans) for messages and
 * hints, with a size, a weight, a tone, tabular figures and truncation. It
 * adds no meaning of its own: paragraphs use `tag: 'p'`, and the state tones
 * (success, attention, danger) always come with a word and an icon from the
 * caller, never colour alone.
 *
 * **Long texts.** `truncate: 'oneLine'` and `'twoLines'` cut the text with …
 * only visually: the DOM keeps the whole text, so screen readers, copy and
 * find in page get all of it. There is no `title` attribute (keyboard and
 * speech users never see one) and no Tooltip (Text is not focusable). So a
 * view that truncates must show the full text where the item opens: the
 * detail panel, the row opened in place, the rename field.
 *
 * @example
 * Text.render({ tag: 'p', font: 'ui', slots: { default: 'The website refused the download.' } })
 *
 * @example
 * Text.render({ size: 'large', truncate: 'twoLines', slots: { default: download.title } })
 * Text.render({ tabular: true, slots: { default: formatSize(bytes) } })
 */
export class TextComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span', 'p', 'div'] })
    this.classes('tw:m-0')
    this.variants('font', { content: 'tw:font-content', ui: 'tw:font-ui' }, { default: 'content' })
    // The line height depends on the font too: the interface one sits behind data-font.
    this.variants('size', {
      large: 'tw:text-base tw:leading-[26px] tw:data-[font=ui]:leading-6',
      medium: 'tw:text-sm tw:leading-[22px] tw:data-[font=ui]:leading-5',
      // the interface's 13px, beside its controls: one line height in either font
      mediumSmall: 'tw:text-[13px] tw:leading-5',
      small: 'tw:text-xs tw:leading-[18px] tw:data-[font=ui]:leading-4',
      // the 11px of a time above a line, such as a timeline entry's: one line height in either font
      xsmall: 'tw:text-[11px] tw:leading-[14px]'
    }, { default: 'medium' })
    this.variants('weight', { normal: '', medium: 'tw:font-medium', semibold: 'tw:font-semibold' }, { default: 'normal' })
    this.variants('tone', {
      default: 'tw:text-ink',
      muted: 'tw:text-ink-muted',
      hint: 'tw:text-hint',
      success: 'tw:text-success',
      attention: 'tw:text-attention',
      danger: 'tw:text-danger'
    }, { default: 'default' })
    this.variants('tabular', { false: '', true: 'tw:tabular-nums' }, { default: false })
    this.variants('truncate', {
      none: '',
      oneLine: 'tw:block tw:min-w-0 tw:truncate',
      // breaks a single long word (a file name without spaces) instead of overflowing
      twoLines: 'tw:min-w-0 tw:line-clamp-2 tw:wrap-break-word'
    }, { default: 'none' })
    this.rendersOne('default', { required: true })
  }

  static template () {
    return this.slots.default.render()
  }
}
