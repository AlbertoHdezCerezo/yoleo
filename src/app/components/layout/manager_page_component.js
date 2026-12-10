import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { AppFooterComponent } from './app_footer_component.js'
import { TopBarComponent } from './top_bar_component.js'

/**
 * The frame of the Manager. With a section (`mode: 'section'`, the default):
 * the TopBar across the top, then a centred 1120px column holding the
 * current section (a `Section`, with its large header, banner and content),
 * which fills the height left; the AppFooter at the bottom. During set-up
 * (`mode: 'setup'`): the same TopBar, in its set-up mode, over a sunk
 * background with the wizard's card centred on it, and the footer. The app
 * layout draws it once and only changes what is inside it.
 *
 * The page owns the landmarks, once each: the TopBar is the `navigation`,
 * the column (or the set-up background) is `main`, the footer is
 * `contentinfo`. The section's title is the page's only `<h1>`; in set-up,
 * the card's heading is. The page fills its parent's height, and puts the
 * footer on the Manager's surface.
 *
 * @example
 * // a section (Dm01)
 * Layout.ManagerPage.render({
 *   slots: {
 *     topBar: { values: { label: 'YoLeo', profileLabel: 'Profile and preferences' }, slots: { tabs, cloudStatus, avatar } },
 *     default: Layout.Section.render({ surface: 'manager', slots: { header, banner, default: listDetailLayout } }),
 *     footer: { values: { version }, slots: { default: 'Not an official reMarkable product' } }
 *   }
 * })
 *
 * @example
 * // set-up (PairP3)
 * Layout.ManagerPage.render({
 *   mode: 'setup',
 *   slots: {
 *     topBar: { mode: 'setup', values: { label: 'YoLeo' }, slots: { setupTitle: 'Set up', help } },
 *     default: setupWizardCard,
 *     footer: { values: { version }, slots: { default: 'Not an official reMarkable product' } }
 *   }
 * })
 */
export class ManagerPageComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // A Dialog opens centred over the frame (see Dialog); scoped, so each frame anchors only its own.
    this.classes('tw:h-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:font-ui ' +
      'tw:[anchor-name:--yo-dialog-container] tw:[anchor-scope:--yo-dialog-container]')
    // where the content sits; the frame around it looks the same in both
    this.variants('mode', { section: '', setup: '' }, { default: 'section' })

    this.rendersOne('topBar', { component: TopBarComponent, required: true })
    // the current section, or the wizard's card in set-up
    this.rendersOne('default', { required: true })
    this.rendersOne('footer', { component: AppFooterComponent, required: true })
  }

  /**
   * The TopBar, the mode's `main`, then the footer.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { topBar, footer } = this.slots
    return html`
      ${topBar.render()}
      ${this.mode === 'setup' ? ManagerPageComponent.setupMain(this) : ManagerPageComponent.sectionMain(this)}
      ${footer.render({ surface: 'manager' })}`
  }

  /**
   * The 1120px column, centred in the width and filling the height left,
   * holding the section.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static sectionMain (renderArguments) {
    const holder = renderArguments.htmlTag('div', { classes: 'tw:relative tw:flex-1 tw:flex tw:justify-center tw:min-h-0' })
    const main = renderArguments.htmlTag('main', { classes: 'tw:w-[1120px] tw:max-w-full tw:flex tw:flex-col' })
    return holder.render(main.render(renderArguments.slots.default.render()))
  }

  /**
   * The sunk background under the TopBar, with the wizard's card centred both ways.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static setupMain (renderArguments) {
    const main = renderArguments.htmlTag('main', { classes: 'tw:flex-1 tw:flex tw:items-center tw:justify-center tw:min-h-0 tw:bg-sunk' })
    return main.render(renderArguments.slots.default.render())
  }
}
