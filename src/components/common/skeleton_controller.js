import { BaseComponent, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'

// A CSS length or percentage: what width and height accept.
const LENGTH = /^\d+(\.\d+)?(px|%|rem|em)$/

/**
 * A flat block in the sunk colour that stands in for content while it loads:
 * a title line, a text line, or a box of any size (a cover). It blinks
 * between two flat tones, like an e-ink refresh, never shimmers, stops after
 * three cycles (4.8 s, within WCAG 2.2.2) and stays still with reduced
 * motion.
 *
 * Always hidden from screen readers: the wait is announced once for the
 * whole area, by the list's `aria-busy` and the view's status region, or by
 * the words and Spinner shown next to it.
 *
 * @example
 * html`${Skeleton.render({ variant: 'title', values: { width: '60%' } })}
 *      ${Skeleton.render({ variant: 'text', values: { width: '70%' } })}`
 * Skeleton.render({ values: { width: '52px', height: '68px' } })   // a document's cover
 */
export class SkeletonController extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    // The iteration count is prefixed so it wins over the theme animation's `infinite`.
    this.classes('tw:block tw:bg-sunk tw:animate-yo-blink tw:motion-safe:[animation-iteration-count:3] tw:motion-reduce:animate-none')
    this.variants('variant', { box: '', title: 'tw:h-4', text: 'tw:h-3' }, { default: 'box' })
    this.value('width', StimulusValueTypes.String, { default: '100%' })
    this.value('height', StimulusValueTypes.String, { default: '16px' })
    this.aria({ hidden: true })
    this.validates('heightOnlyForBox', 'widthAndHeightMustBeLengths')
  }

  /**
   * Title and text lines have a fixed height; only a box takes one. `values`
   * is what the caller passed: `height` alone would read its default.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static heightOnlyForBox ({ variant, values }) {
    return variant === 'box' || values.height === undefined
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} whether both are a CSS length or percentage, so nothing else reaches the style
   */
  static widthAndHeightMustBeLengths ({ width, height }) {
    return LENGTH.test(width) && LENGTH.test(height)
  }

  static template () {
    return nothing
  }

  // Sizes go through the CSSOM, not a style attribute: a page's strict
  // Content Security Policy blocks style attributes but not element.style,
  // and the link widget (Wx04) lives on web pages.
  widthValueChanged () {
    this.#applySize()
  }

  heightValueChanged () {
    this.#applySize()
  }

  // A box takes the height; a line drops it for its own.
  variantValueChanged () {
    this.#applySize()
  }

  #applySize () {
    this.element.style.width = this.widthValue
    this.element.style.height = this.variantValue === 'box' ? this.heightValue : ''
  }
}
