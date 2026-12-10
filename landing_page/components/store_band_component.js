import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { STORES } from '../lib/stores.js'

/**
 * The dark band near the foot of every page with a link to each store YoLeo
 * is published in, the first one filled. Its content is drawn in the dark
 * appearance, whatever the page's. The page gives it the id the header's
 * install button leads to.
 *
 * @example
 * Webpage.StoreBand.render({ id: 'install' })
 */
export class StoreBandComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes('tw:bg-band')
    // The heading's id is built from the element's id: the caller's or the generated one.
    this.aria({ labelledby: ({ id }) => `${id}-heading` })
  }

  static template () {
    return html`
      <div data-appearance="dark" class="${CONTAINER} tw:flex tw:flex-wrap tw:items-center tw:gap-6 tw:py-14">
        <div class="tw:grow tw:basis-80">
          ${HeadingComponent.render({ id: `${this.id}-heading`, size: 'large', slots: { default: 'Free, for Chrome, Firefox and Edge.' } })}
          ${TextComponent.render({
            tag: 'p',
            font: 'ui',
            size: 'large',
            tone: 'muted',
            classes: { 'tw:mt-2': true },
            slots: { default: 'Coming soon: the store pages open once YoLeo is released.' }
          })}
        </div>
        <div class="tw:flex tw:flex-wrap tw:gap-3">
          ${STORES.map((store, index) => ButtonComponent.render({
            tag: 'a',
            size: 'large',
            variant: index === 0 ? 'primary' : 'default',
            // the others are outlined on the band, not filled
            classes: { 'tw:bg-surface': false, 'tw:bg-transparent': index > 0 },
            attributes: { href: store.href },
            slots: { default: store.name }
          }))}
        </div>
      </div>`
  }
}
