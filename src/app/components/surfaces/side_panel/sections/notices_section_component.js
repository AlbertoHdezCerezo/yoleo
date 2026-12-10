import { BaseNoticesSection } from '../../../notices/base_notices_section.js'
import { html } from '../../../../../lib/ui_framework/index.js'
import { SectionComponent } from '../../../layout/section_component.js'

/**
 * The side panel's Notices section: the timeline of notices, and the open
 * notice's details pinned above it, in the "Selected" block, with Close.
 * See BaseNoticesSection and docs/design/pages.md.
 *
 * @example
 * // the side panel layout's sectionComponents
 * Surfaces.SidePanel.Sections.NoticesSection.render({
 *   values: { cloudState: this.cloudState, item: this.item },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }   // event.detail: { section, item }
 * })
 */
export class NoticesSectionComponent extends BaseNoticesSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--side-panel--sections--notices-section:switch-section' })
  }

  static get surface () {
    return 'sidePanel'
  }

  /**
   * The timeline, under the open notice's pinned details.
   *
   * @this {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const open = BaseNoticesSection.openNoticeOf(this)
    return SectionComponent.render({
      surface: 'sidePanel',
      slots: {
        header: BaseNoticesSection.headerFor(this),
        pinned: open ? BaseNoticesSection.pinnedFor(this, open) : null,
        banner: BaseNoticesSection.bannerFor(this),
        default: html`${BaseNoticesSection.listColumnFor(this)}${BaseNoticesSection.overlaysFor(this)}`
      }
    })
  }
}
