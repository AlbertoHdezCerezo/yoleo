import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { AppFooterComponent } from './app_footer_component.js'
import { NavRailComponent } from './nav_rail_component.js'

/**
 * The frame of the popup and the side panel: the NavRail on the left, the
 * current section on the right (a `Section`, with its header, pinned block,
 * banner and content), and the AppFooter across the bottom. The app layout
 * draws it once and only changes the section inside it.
 *
 * The frame fills its parent's height: the popup's or the side panel's
 * body sets the size, never the frame. It gives the page its landmarks
 * once: the rail is the `navigation`, the right column is `main`, holding
 * the section's `<h1>`, and the footer is `contentinfo`. It puts the footer
 * on the frame's `surface`.
 *
 * @example
 * // Downloads, side panel (Ds01)
 * Layout.PanelFrame.render({
 *   surface: 'sidePanel',
 *   slots: {
 *     rail: railOptions,
 *     default: Layout.Section.render({ surface: 'sidePanel', slots: { header, pinned, banner, default: downloadsList } }),
 *     footer: { values: { version }, slots: { default: 'Not an official reMarkable product' } }
 *   }
 * })
 */
export class PanelFrameComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // A Dialog opens centred over the frame (see Dialog); scoped, so each frame anchors only its own.
    this.classes('tw:h-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:font-ui ' +
      'tw:[anchor-name:--yo-dialog-container] tw:[anchor-scope:--yo-dialog-container]')
    // The two surfaces draw the same frame; the browser sets their size, and AppFooter its padding.
    this.variants('surface', { popup: '', sidePanel: '' }, { default: 'popup' })

    this.rendersOne('rail', { component: NavRailComponent, required: true })
    // the current section
    this.rendersOne('default', { required: true })
    this.rendersOne('footer', { component: AppFooterComponent, required: true })
  }

  /**
   * The rail and the `main` column, holding the section, side by side; then
   * the footer.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { rail, footer } = this.slots
    const row = this.htmlTag('div', { classes: 'tw:flex-1 tw:flex tw:min-h-0' })
    const main = this.htmlTag('main', { classes: 'tw:flex-1 tw:flex tw:flex-col tw:min-w-0' })
    return html`
      ${row.render(html`${rail.render()}${main.render(this.slots.default.render())}`)}
      ${footer.render({ surface: this.surface })}`
  }
}
