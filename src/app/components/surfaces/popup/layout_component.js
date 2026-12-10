import { PanelFrameComponent } from '../../layout/panel_frame_component.js'
import { BaseLayout, NEW_DOWNLOAD } from '../base_layout.js'
import { NewDownloadSectionComponent } from './sections/new_download_section_component.js'

/**
 * The popup's layout: PanelFrame with the NavRail and the footer, and the
 * current section inside it. The profile and the set-up wizard open the
 * Manager, and the popup closes, since the Manager is in front.
 * See BaseLayout and docs/design/pages.md.
 *
 * @example
 * render(Surfaces.Popup.Layout.render({ values: { version } }), document.body)
 */
export class LayoutComponent extends BaseLayout {
  static get surface () {
    return 'popup'
  }

  static get sectionComponents () {
    return { [NEW_DOWNLOAD]: NewDownloadSectionComponent }
  }

  static frame (layout, { sections, section, footer }) {
    return PanelFrameComponent.render({
      surface: 'popup',
      slots: { rail: BaseLayout.navigationOf(layout, sections, 'items'), default: section, footer }
    })
  }

  async openInManager (where) {
    await super.openInManager(where)
    window.close()
  }
}
