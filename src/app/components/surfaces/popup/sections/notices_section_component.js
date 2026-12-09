import { BaseNoticesSection } from '../../../notices/base_notices_section.js'
import { html } from '../../../../../lib/ui_framework/index.js'
import { SectionComponent } from '../../../layout/section_component.js'

/**
 * The popup's Notices section: the timeline of notices; opening one drills
 * in, its details in the timeline's place under a "Notice" header with Back
 * (decision 5). See BaseNoticesSection and docs/design/pages.md.
 *
 * @example
 * // the popup layout's sectionComponents
 * Surfaces.Popup.Sections.NoticesSection.render({
 *   values: { cloudState: this.cloudState, item: this.item },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }   // event.detail: { section, item }
 * })
 */
export class NoticesSectionComponent extends BaseNoticesSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--popup--sections--notices-section:switch-section' })
  }

  static get surface () {
    return 'popup'
  }

  /**
   * The timeline, or the open notice's details in its place.
   *
   * @this {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const open = BaseNoticesSection.openNoticeOf(this)
    return SectionComponent.render({
      surface: 'popup',
      slots: {
        header: open ? BaseNoticesSection.drillInHeaderFor(this) : BaseNoticesSection.headerFor(this),
        banner: BaseNoticesSection.bannerFor(this),
        default: html`${open
          ? html`<div class="tw:px-8 tw:py-5">${BaseNoticesSection.detailFor(this, open)}</div>`
          : BaseNoticesSection.listColumnFor(this)}${BaseNoticesSection.overlaysFor(this)}`
      }
    })
  }
}
