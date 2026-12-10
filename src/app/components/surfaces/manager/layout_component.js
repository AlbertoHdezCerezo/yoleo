import { ShowManager } from '../../../managers/profile/show_manager.js'
import { ManagerPageComponent } from '../../layout/manager_page_component.js'
import { BaseLayout, NAVIGATION_LABEL, RAIL_SECTIONS } from '../base_layout.js'

/** The sections only the Manager shows, besides the rail's. */
const MANAGER_SECTIONS = Object.freeze(['profile', 'pairing'])

/** Between a section's name and the product's in the tab's title. */
const TITLE_SEPARATOR = ' · '

/**
 * The Manager's layout: ManagerPage with the TopBar and the footer, and the
 * current section inside it. It shows every section, the profile and the
 * set-up wizard too, and opens on the one its address names
 * (`?section=…&item=…`, read once by the page). With no account it opens on
 * the wizard (UC1). The tab's title follows the section and the language,
 * so the tab and screen readers say where the user is.
 * See BaseLayout and docs/design/pages.md.
 *
 * @example
 * render(Surfaces.Manager.Layout.render({ values: { section: 'documents', item: 'd12', version } }), document.body)
 */
export class LayoutComponent extends BaseLayout {
  static get surface () {
    return 'manager'
  }

  static get sections () {
    return [...RAIL_SECTIONS, ...MANAGER_SECTIONS]
  }

  static frame (layout, { sections, section, footer }) {
    return ManagerPageComponent.render({
      slots: { topBar: BaseLayout.navigationOf(layout, sections, 'tabs'), default: section, footer }
    })
  }

  /** Checks the cloud, and with no account opens the set-up wizard (UC1). */
  connect () {
    super.connect()
    this.run('showing the set-up wizard', () => this.#setUpFirst())
  }

  /** The section has rendered: the tab's title follows it. */
  sectionValueChanged () {
    this.#writeTitle()
    super.sectionValueChanged()
  }

  /**
   * The page has rendered in the language: the tab's title follows it.
   *
   * @param {string} language
   */
  languageValueChanged (language) {
    super.languageValueChanged(language)
    this.#writeTitle()
  }

  #writeTitle () {
    document.title = `${BaseLayout.titleOf(this.sectionValue)}${TITLE_SEPARATOR}${NAVIGATION_LABEL}`
  }

  async #setUpFirst () {
    if (await ShowManager.call() !== null) return

    this.itemValue = ''
    this.sectionValue = 'pairing'
  }
}
