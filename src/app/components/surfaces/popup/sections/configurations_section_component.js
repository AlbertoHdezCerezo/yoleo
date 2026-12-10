import { BaseConfigurationsSection } from '../../../configurations/base_configurations_section.js'

/**
 * The popup's Configurations section (Cp01–Cp21): the default and the site
 * configurations, each row opening in place with its editor, a site being
 * added first in the Sites list. See BaseConfigurationsSection and
 * docs/design/pages.md, "The sections' contract".
 *
 * @example
 * // the popup's layout, for the configurations section
 * Surfaces.Popup.Sections.ConfigurationsSection.render({
 *   values: { cloudState: this.cloudState, item: this.item },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
 * })
 */
export class ConfigurationsSectionComponent extends BaseConfigurationsSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--popup--sections--configurations-section:switch-section' })
  }

  static get surface () {
    return 'popup'
  }

  /**
   * The lists, the open configuration's editor in its row.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static contentFor (view) {
    return BaseConfigurationsSection.listsFor(view, { opensInPlace: true })
  }
}
