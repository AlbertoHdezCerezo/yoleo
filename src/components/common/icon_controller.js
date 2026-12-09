import { unsafeSVG } from 'lit-html/directives/unsafe-svg.js'
import { BaseComponent, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { icons } from './icons.js'

/**
 * One icon of YoLeo's set (icons.js), drawn in the text colour, so a parent's
 * `tw:text-danger` colours it, in light and dark. Decorative by default,
 * hidden from screen readers; an icon that means something on its own gets a
 * `label`, which makes it an image with that name.
 *
 * @example
 * Icon.render({ values: { name: 'download' } })                 // decorative
 * Icon.render({ values: { name: 'alert', label: 'Warning' } })  // role="img", aria-label="Warning"
 * Icon.render({ size: 'small', values: { name: 'check' } })     // 12px, inside small labels
 * Icon.render({ size: 'large', values: { name: 'list' } })      // 20px, on the navigation rail
 */
export class IconController extends BaseComponent {
  static {
    this.defaultTag('svg', { allowed: ['svg'] })
    this.attribute({
      viewBox: '0 0 16 16',
      // old browsers put SVGs in the Tab order otherwise
      focusable: 'false',
      role: ({ label }) => (label ? 'img' : null)
    })
    this.aria({
      hidden: ({ label }) => (label ? null : true),
      label: ({ label }) => label || null
    })
    this.classes('tw:shrink-0 tw:fill-none tw:stroke-current tw:[stroke-linecap:square] tw:[stroke-linejoin:miter]')
    // the small size draws the same shape with a thicker stroke, and the large one with a thinner
    // stroke, so the line keeps its weight
    this.variants('size', {
      medium: 'tw:size-4 tw:[stroke-width:1.5]',
      small: 'tw:size-3 tw:[stroke-width:1.75]',
      large: 'tw:size-5 tw:[stroke-width:1.2]'
    }, { default: 'medium' })
    this.value('name', StimulusValueTypes.String)
    this.value('label', StimulusValueTypes.String, { default: '' })
    this.validates('nameMustBeOneOfTheIcons')
  }

  /**
   * @param {{ name: string }} renderArguments
   * @returns {boolean} whether the name is one of the set
   */
  static nameMustBeOneOfTheIcons ({ name }) {
    return Object.hasOwn(icons, name)
  }

  /**
   * The icon's shapes, from the set, which is ours and never user input.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html/directive.js').DirectiveResult}
   */
  static template () {
    return unsafeSVG(icons[this.name])
  }
}
