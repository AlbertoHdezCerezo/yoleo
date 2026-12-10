import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { INSTALL_ID } from '../lib/stores.js'
import { FooterComponent } from './footer_component.js'
import { HeaderComponent } from './header_component.js'
import { IndependenceStripComponent } from './independence_strip_component.js'
import { StoreBandComponent } from './store_band_component.js'

/**
 * The frame of every page of the site: the independence strip, the header,
 * the page's own content in `<main>`, the store band and the footer. It
 * fills at least the window's height, so the footer stays at the bottom of
 * a short page. The strip and the footer come with it, so no page can leave
 * out the independence statement (CP-3).
 *
 * @example
 * Webpage.Page.render({ slots: { default: html`<p>The page’s content</p>` } })
 */
export class PageComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:min-h-screen tw:bg-page tw:text-ink tw:font-ui')
    // what the page shows in its main landmark; empty while a page has no sections yet
    this.rendersOne('default')
  }

  static template () {
    return html`
      ${IndependenceStripComponent.render()}
      ${HeaderComponent.render()}
      <main id="main" class="tw:grow">${this.slots.default.render()}</main>
      ${StoreBandComponent.render({ id: INSTALL_ID })}
      ${FooterComponent.render()}`
  }
}
