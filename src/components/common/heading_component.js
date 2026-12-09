import { BaseComponent, html } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'

/**
 * A title in the content font (Literata). The caller chooses the level
 * (`h1`–`h6`) by the page's outline and the size by the look: the size never
 * decides the level. Use it only for titles; text that should just look bold
 * is a Text with `weight: 'semibold'`. A dialog's title is a Heading with an
 * `id` the dialog points `aria-labelledby` at.
 *
 * A leading or a trailing icon sits beside the title, sized to it and lined
 * up with its first line. It is decorative unless the caller gives it a
 * `label`, so the heading's name stays the title.
 *
 * @example
 * Heading.render({ tag: 'h2', size: 'small', id: 'confirm-title', slots: { default: 'Remove 3 downloads from the list?' } })
 *
 * @example
 * Heading.render({ slots: { default: 'Papers', leadingVisual: { values: { name: 'folder' } } } })
 *
 * @example
 * // a kicker above the title is an Eyebrow inside the heading, so it reads in one piece
 * Heading.render({
 *   tag: 'h1',
 *   size: 'large',
 *   slots: { default: html`${Eyebrow.render({ classes: 'tw:block tw:mb-2', slots: { default: 'Step 2 of 4' } })}Connect YoLeo to your reMarkable` }
 * })
 */
export class HeadingComponent extends BaseComponent {
  static {
    this.defaultTag('h2', { allowed: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] })
    // with an icon beside it, the title and its icons sit in a row
    this.classes('tw:m-0 tw:font-content tw:text-ink tw:has-[>svg]:flex tw:has-[>svg]:items-start tw:has-[>svg]:gap-2')
    // The theme's --text-*--line-height values match the sheet, except xsmall's 22px.
    // Each size scales its icons, and the top margin centres them on the first line.
    this.variants('size', {
      display: 'tw:text-4xl tw:font-semibold tw:tracking-[-0.02em] tw:[&>svg]:size-8 tw:[&>svg]:mt-1',
      large: 'tw:text-3xl tw:font-semibold tw:tracking-[-0.015em] tw:[&>svg]:size-7 tw:[&>svg]:mt-1',
      medium: 'tw:text-2xl tw:font-medium tw:tracking-[-0.01em] tw:[&>svg]:size-6 tw:[&>svg]:mt-1',
      small: 'tw:text-xl tw:font-medium tw:[&>svg]:size-5 tw:[&>svg]:mt-1',
      xsmall: 'tw:text-base tw:leading-[22px] tw:font-semibold tw:[&>svg]:size-4 tw:[&>svg]:mt-0.75'
    }, { default: 'medium' })
    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: IconComponent })
    this.rendersOne('trailingVisual', { component: IconComponent })
  }

  static template () {
    const { default: title, leadingVisual, trailingVisual } = this.slots
    if (!leadingVisual.hasContent && !trailingVisual.hasContent) return title.render()
    // the title in a box of its own, so it wraps beside the icons rather than under them
    return html`${leadingVisual.render()}<span class="tw:min-w-0">${title.render()}</span>${trailingVisual.render()}`
  }
}
