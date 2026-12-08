import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { BannerComponent } from '../../../lib/ui_framework/components/banner_component.js'
import { AppFooterComponent } from './app_footer_component.js'
import { SectionHeaderComponent } from './section_header_component.js'
import { NavRailComponent } from './nav_rail_component.js'
import { SidePanelPinnedAreaComponent } from './side_panel_pinned_area_component.js'

/**
 * The shell every section renders in, in the popup and in the side panel: the
 * NavRail on the left; on the right, the section's small header, the pinned
 * block (side panel only), then the section's content, with the flush banner
 * at its top when there is one; the AppFooter across the bottom. Only the
 * content scrolls, so the rail, the header and the footer stay in view.
 *
 * The frame fills its parent's height: the popup's or the side panel's
 * body sets the size, never the frame. It gives the page its landmarks
 * once: the rail is the `navigation`, the right column is `main`, holding
 * the header's `<h1>`, and the footer is `contentinfo`.
 *
 * The frame decides how its children look: the header small, the banner
 * flush, and the footer on the frame's `surface`.
 *
 * @example
 * // Downloads, side panel (Ds01)
 * Layout.PanelFrame.render({
 *   surface: 'sidePanel',
 *   slots: {
 *     rail: railOptions,
 *     header: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons: [select], menu: more } },
 *     pinned: this.current ? { slots: { eyebrow: 'Now', default: currentDownload } } : null,
 *     banner: this.connected ? null : { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } },
 *     default: html`${searchFilterBar}${downloadsList}`,
 *     footer: { values: { version }, slots: { default: 'Not an official reMarkable product' } }
 *   }
 * })
 */
export class PanelFrameComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:h-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:font-ui')
    // The two surfaces draw the same shell; the browser sets their size, and AppFooter its padding.
    this.variants('surface', { popup: '', sidePanel: '' }, { default: 'popup' })

    this.rendersOne('rail', { component: NavRailComponent, required: true })
    this.rendersOne('header', { component: SectionHeaderComponent, required: true })
    this.rendersOne('pinned', { component: SidePanelPinnedAreaComponent })
    this.rendersOne('banner', { component: BannerComponent })
    this.rendersOne('default', { required: true })
    this.rendersOne('footer', { component: AppFooterComponent, required: true })

    this.validates('pinnedOnlyInTheSidePanel')
  }

  /**
   * The popup has no pinned block: only the side panel is tall enough to
   * keep one above the list.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static pinnedOnlyInTheSidePanel ({ surface, slots }) {
    return !slots.pinned.hasContent || surface === 'sidePanel'
  }

  /**
   * The rail and the `main` column side by side, then the footer. In the
   * column, the header and the pinned block stay; the content under them
   * scrolls, with the banner at its top.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { rail, header, pinned, banner, footer } = this.slots
    const row = this.htmlTag('div', { classes: 'tw:flex-1 tw:flex tw:min-h-0' })
    const main = this.htmlTag('main', { classes: 'tw:flex-1 tw:flex tw:flex-col tw:min-w-0' })
    const content = this.htmlTag('div', { classes: 'tw:relative tw:flex-1 tw:overflow-y-auto' })
    return html`
      ${row.render(html`
        ${rail.render()}
        ${main.render(html`
          ${header.render({ size: 'small' })}
          ${pinned.render()}
          ${content.render(html`${banner.render({ flush: true })}${this.slots.default.render()}`)}`)}`)}
      ${footer.render({ surface: this.surface })}`
  }
}
