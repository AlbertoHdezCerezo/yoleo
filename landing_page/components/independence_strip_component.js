import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { IconComponent } from '../../src/lib/ui_framework/components/icon_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'

/**
 * The strip at the very top of every page that says YoLeo is an independent
 * project (CP-3). A `note`, so screen readers announce it as an aside.
 *
 * @example
 * Webpage.IndependenceStrip.render()
 */
export class IndependenceStripComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:bg-sunk tw:border-b tw:border-line')
    this.attribute({ role: 'note' })
  }

  static template () {
    return html`
      <div class="${CONTAINER} tw:flex tw:items-center tw:justify-center tw:gap-2 tw:py-2 tw:text-center tw:text-ink-muted">
        ${IconComponent.render({ values: { name: 'info' } })}
        ${TextComponent.render({
          tag: 'p',
          font: 'ui',
          size: 'mediumSmall',
          tone: 'muted',
          slots: {
            default: html`<strong>${TextComponent.render({ font: 'ui', size: 'mediumSmall', weight: 'semibold', slots: { default: 'Independent project.' } })}</strong>
              YoLeo is not made by, endorsed by or affiliated with reMarkable AS.`
          }
        })}
      </div>`
  }
}
