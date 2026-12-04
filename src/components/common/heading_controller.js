import { BaseComponent } from '../../lib/ui_framework/index.js'

/**
 * A title in the content font (Literata). The caller chooses the level
 * (`h1`–`h6`) by the page's outline and the size by the look: the size never
 * decides the level. Use it only for titles; text that should just look bold
 * is a Text with `weight: 'semibold'`. A dialog's title is a Heading with an
 * `id` the dialog points `aria-labelledby` at.
 *
 * @example
 * Heading.render({ tag: 'h2', size: 'small', id: 'confirm-title', slots: { default: 'Remove 3 downloads from the list?' } })
 *
 * @example
 * // a kicker above the title is an Eyebrow inside the heading, so it reads in one piece
 * Heading.render({
 *   tag: 'h1',
 *   size: 'large',
 *   slots: { default: html`${Eyebrow.render({ classes: 'tw:block tw:mb-2', slots: { default: 'Step 2 of 4' } })}Connect YoLeo to your reMarkable` }
 * })
 */
export default class Heading extends BaseComponent {
  static {
    this.defaultTag('h2', { allowed: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] })
    this.classes('tw:m-0 tw:font-content tw:text-ink')
    // the theme's --text-*--line-height values match the sheet, except xsmall's 22px
    this.variants('size', {
      display: 'tw:text-4xl tw:font-semibold tw:tracking-[-0.02em]',
      large: 'tw:text-3xl tw:font-semibold tw:tracking-[-0.015em]',
      medium: 'tw:text-2xl tw:font-medium tw:tracking-[-0.01em]',
      small: 'tw:text-xl tw:font-medium',
      xsmall: 'tw:text-base tw:leading-[22px] tw:font-semibold'
    }, { default: 'medium' })
    this.rendersOne('default', { required: true })
  }

  static template () {
    return this.slots.default
  }
}
