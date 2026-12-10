import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { INSTALL_ID } from '../lib/stores.js'
import { HeroDemoComponent } from './hero_demo_component.js'

/** The demo's section, which "See how it works" leads to. */
const DEMO_ID = 'demo'

/**
 * The top of the landing page (G1): what YoLeo is, the headline, a line on
 * how it works, "Add to your browser", which leads to the store band, and
 * "See how it works", which leads to the guided demo under it
 * (`Webpage.HeroDemo`).
 *
 * @example
 * Webpage.Hero.render()
 */
export class HeroComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes(`${CONTAINER} tw:flex tw:flex-col tw:gap-8 tw:pt-12 tw:pb-16 tw:md:pt-16 tw:md:pb-20`)
  }

  static template () {
    const intro = this.htmlTag('section', { classes: 'tw:flex tw:flex-col tw:items-center tw:gap-4 tw:text-center', aria: { labelledby: `${this.id}-title` } })
    const demo = this.htmlTag('section', { id: DEMO_ID, classes: 'tw:scroll-mt-6', aria: { label: 'How YoLeo works, step by step' } })
    return html`
      ${intro.render(html`
        ${EyebrowComponent.render({ tag: 'p', classes: { 'tw:text-hint': false, 'tw:text-ink-muted': true }, slots: { default: 'An independent browser extension for reMarkable' } })}
        ${HeadingComponent.render({
          tag: 'h1',
          id: `${this.id}-title`,
          size: 'display',
          classes: { 'tw:max-w-205': true, 'tw:md:text-display': true },
          slots: { default: 'From a link on the web to your reMarkable in two clicks.' }
        })}
        ${TextComponent.render({
          tag: 'p',
          font: 'ui',
          size: 'large',
          tone: 'muted',
          classes: 'tw:max-w-155',
          slots: { default: 'YoLeo puts a small mark next to every document link. Click it, check the folder, press Download, and keep reading.' }
        })}
        <div class="tw:flex tw:flex-wrap tw:justify-center tw:gap-3 tw:mt-2">
          ${ButtonComponent.render({
            tag: 'a',
            variant: 'primary',
            size: 'large',
            attributes: { href: `#${INSTALL_ID}` },
            slots: { default: 'Add to your browser', leadingVisual: { values: { name: 'download' } } }
          })}
          ${ButtonComponent.render({ tag: 'a', size: 'large', attributes: { href: `#${DEMO_ID}` }, slots: { default: 'See how it works' } })}
        </div>`)}
      ${demo.render(HeroDemoComponent.render({ id: `${this.id}-demo` }))}`
  }
}
