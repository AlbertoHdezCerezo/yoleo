import { BaseComponent } from '../../lib/ui_framework/index.js'

/**
 * The small caps label that names a section or sits above a heading, in the
 * interface font. The caller writes it in sentence case ("Sites"); the
 * capitals are only CSS, so screen readers read words, not letters.
 *
 * To name a section, put it inside that section's heading element; as a
 * kicker above a title, put it inside the Heading, so the heading reads in
 * one piece.
 *
 * @example
 * html`<h2 class="tw:m-0 tw:flex tw:items-center tw:gap-2">${Eyebrow.render({ slots: { default: 'Sites' } })}</h2>`
 */
export class EyebrowComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span', 'p'] })
    this.classes('tw:m-0 tw:font-ui tw:text-xs tw:font-semibold tw:tracking-[0.1em] tw:uppercase tw:text-hint')
    this.rendersOne('default', { required: true })
  }

  static template () {
    return this.slots.default.render()
  }
}
