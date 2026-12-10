import { BaseNoticesSection } from '../../../notices/base_notices_section.js'
import { html } from '../../../../../lib/ui_framework/index.js'
import { ListDetailLayoutComponent } from '../../../layout/list_detail_layout_component.js'
import { SectionComponent } from '../../../layout/section_component.js'

/**
 * The Manager's Notices section: the timeline of notices beside the open
 * notice's details, or a placeholder until one is open (ListDetailLayout).
 * See BaseNoticesSection and docs/design/pages.md.
 *
 * @example
 * // the Manager layout's sectionComponents
 * Surfaces.Manager.Sections.NoticesSection.render({
 *   values: { cloudState: this.cloudState, item: this.item },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }   // event.detail: { section, item }
 * })
 */
export class NoticesSectionComponent extends BaseNoticesSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--manager--sections--notices-section:switch-section' })
  }

  static get surface () {
    return 'manager'
  }

  /**
   * The timeline and the details, side by side.
   *
   * @this {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const open = BaseNoticesSection.openNoticeOf(this)
    return SectionComponent.render({
      surface: 'manager',
      slots: {
        header: BaseNoticesSection.headerFor(this),
        banner: BaseNoticesSection.bannerFor(this),
        default: html`${ListDetailLayoutComponent.render({
          slots: {
            list: BaseNoticesSection.listColumnFor(this),
            detail: open ? BaseNoticesSection.detailFor(this, open) : null,
            placeholder: {
              slots: {
                visual: { values: { name: 'bell' } },
                heading: 'Select a notice',
                description: 'What happened, what you can do, and the download or document it’s about.'
              }
            }
          }
        })}${BaseNoticesSection.overlaysFor(this)}`
      }
    })
  }
}
