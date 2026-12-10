import { PanelFrameComponent } from '../../layout/panel_frame_component.js'
import { BaseLayout, NEW_DOWNLOAD } from '../base_layout.js'
import { NewDownloadSectionComponent } from './sections/new_download_section_component.js'

/**
 * The side panel's layout: PanelFrame with the NavRail and the footer, and
 * the current section inside it. The profile and the set-up wizard open the
 * Manager; the side panel stays open beside it.
 * See BaseLayout and docs/design/pages.md.
 *
 * @example
 * render(Surfaces.SidePanel.Layout.render({ values: { version } }), document.body)
 */
export class LayoutComponent extends BaseLayout {
  static get surface () {
    return 'sidePanel'
  }

  static get sectionComponents () {
    return { [NEW_DOWNLOAD]: NewDownloadSectionComponent }
  }

  static frame (layout, { sections, section, footer }) {
    return PanelFrameComponent.render({
      surface: 'sidePanel',
      slots: { rail: BaseLayout.navigationOf(layout, sections, 'items'), default: section, footer }
    })
  }
}
