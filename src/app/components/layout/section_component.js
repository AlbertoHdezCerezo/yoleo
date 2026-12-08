import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { BannerComponent } from '../../../lib/ui_framework/components/banner_component.js'
import { SectionHeaderComponent } from './section_header_component.js'
import { SidePanelPinnedAreaComponent } from './side_panel_pinned_area_component.js'

/** The pages a section is drawn in. */
const SURFACES = Object.freeze({ popup: '', sidePanel: '', manager: '' })
const MANAGER = 'manager'

/**
 * What every section of YoLeo draws inside the page's frame (PanelFrame or
 * ManagerPage): its header, the pinned block (side panel only), the "Not
 * connected" banner when there is one, and its content.
 *
 * In the popup and the side panel the header is small, and the header and
 * the pinned block stay while the content under them scrolls, with the
 * banner, flush, at its top. In the Manager the header is large, the banner
 * flush under it, and the content fills the height left.
 *
 * The section decides how its children look: the header's size and the
 * banner's flush look, replacing any the caller passes. Its header's title
 * is the page's only `<h1>`; the frame around it owns the landmarks.
 *
 * @example
 * // Downloads, side panel (Ds01)
 * Layout.Section.render({
 *   surface: 'sidePanel',
 *   slots: {
 *     header: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons: [select], menu: more } },
 *     pinned: this.current ? { slots: { eyebrow: 'Now', default: currentDownload } } : null,
 *     banner: this.connected ? null : { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } },
 *     default: html`${searchFilterBar}${downloadsList}`
 *   }
 * })
 */
export class SectionComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex-1 tw:flex tw:flex-col tw:min-h-0')
    this.variants('surface', SURFACES, { default: 'popup' })

    this.rendersOne('header', { component: SectionHeaderComponent, required: true })
    this.rendersOne('pinned', { component: SidePanelPinnedAreaComponent })
    this.rendersOne('banner', { component: BannerComponent })
    this.rendersOne('default', { required: true })

    this.validates('pinnedOnlyInTheSidePanel')
  }

  /**
   * Only the side panel is tall enough to keep a pinned block above the list.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static pinnedOnlyInTheSidePanel ({ surface, slots }) {
    return !slots.pinned.hasContent || surface === 'sidePanel'
  }

  /**
   * The large header, the banner and the content in the Manager; the small
   * header, the pinned block and the scrolling content in the popup and
   * the side panel.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { header, pinned, banner } = this.slots
    if (this.surface === MANAGER) {
      const content = this.htmlTag('div', { classes: 'tw:flex-1 tw:flex tw:min-h-0' })
      return html`
        ${header.render({ size: 'large' })}
        ${banner.render({ flush: true })}
        ${content.render(this.slots.default.render())}`
    }

    const content = this.htmlTag('div', { classes: 'tw:relative tw:flex-1 tw:overflow-y-auto' })
    return html`
      ${header.render({ size: 'small' })}
      ${pinned.render()}
      ${content.render(html`${banner.render({ flush: true })}${this.slots.default.render()}`)}`
  }
}
