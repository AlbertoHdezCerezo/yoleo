import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { BannerComponent } from '../../../lib/ui_framework/components/banner_component.js'
import { AppFooterComponent } from './app_footer_component.js'
import { SectionHeaderComponent } from './section_header_component.js'
import { TopBarComponent } from './top_bar_component.js'

/**
 * The shell every Manager page renders in. In an section (`mode: 'section'`, the
 * default): the TopBar across the top, then a centred 1120px column with
 * the section's large header, the "Not connected" banner when there is one,
 * flush under the header, and the section's content (a ListDetailLayout),
 * which fills the height left; the AppFooter at the bottom. During set-up
 * (`mode: 'setup'`): the same TopBar, in its set-up mode, over a sunk
 * background with the wizard's card centred on it, and the footer.
 *
 * The page owns the landmarks, once each: the TopBar is the `navigation`,
 * the column (or the set-up section) is `main`, the footer is `contentinfo`.
 * The header's title is the page's only `<h1>`; in set-up, the card's
 * heading is. The page fills its parent's height.
 *
 * The page sets what every Manager page shares: the header's large size,
 * the banner's flush look and the footer's Manager surface, replacing any
 * the caller passes.
 *
 * @example
 * // an section (Dm01)
 * Layout.ManagerPage.render({
 *   slots: {
 *     topBar: { values: { label: 'YoLeo', profileLabel: 'Profile and preferences' }, slots: { tabs, cloudStatus, avatar } },
 *     header: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons, menu } },
 *     banner: this.connected ? null : { variant: 'attention', slots: { heading: 'Not connected to the reMarkable cloud' } },
 *     default: Layout.ListDetailLayout.render({ slots: { list, detail, placeholder } }),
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
    this.classes('tw:h-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:font-ui')
    // which parts show and where the content sits; the frame around them looks the same in both
    this.variants('mode', { section: '', setup: '' }, { default: 'section' })

    this.rendersOne('topBar', { component: TopBarComponent, required: true })
    this.rendersOne('header', { component: SectionHeaderComponent })
    this.rendersOne('banner', { component: BannerComponent })
    this.rendersOne('default', { required: true })
    this.rendersOne('footer', { component: AppFooterComponent, required: true })

    this.validates('areaNeedsAHeader', 'setupHasNoHeaderOrBanner')
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static areaNeedsAHeader ({ mode, slots }) {
    return mode !== 'section' || slots.header.hasContent
  }

  /**
   * Set-up has nowhere to show an section's header or banner: the wizard's
   * card carries its own heading.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static setupHasNoHeaderOrBanner ({ mode, slots }) {
    return mode !== 'setup' || (!slots.header.hasContent && !slots.banner.hasContent)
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
      ${this.mode === 'setup' ? ManagerPageComponent.setupMain(this) : ManagerPageComponent.areaMain(this)}
      ${footer.render({ surface: 'manager' })}`
  }

  /**
   * The 1120px column, centred in the width and filling the height left:
   * the large header, the banner flush under it, and the content taking
   * the rest.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static areaMain (renderArguments) {
    const { header, banner, default: content } = renderArguments.slots
    const holder = renderArguments.htmlTag('div', { classes: 'tw:relative tw:flex-1 tw:flex tw:justify-center tw:min-h-0' })
    const main = renderArguments.htmlTag('main', { classes: 'tw:w-[1120px] tw:max-w-full tw:flex tw:flex-col' })
    const contentHolder = renderArguments.htmlTag('div', { classes: 'tw:flex-1 tw:flex tw:min-h-0' })
    return holder.render(main.render(html`
      ${header.render({ size: 'large' })}
      ${banner.render({ flush: true })}
      ${contentHolder.render(content.render())}`))
  }

  /**
   * The sunk section under the TopBar, with the wizard's card centred both ways.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static setupMain (renderArguments) {
    const main = renderArguments.htmlTag('main', { classes: 'tw:flex-1 tw:flex tw:items-center tw:justify-center tw:min-h-0 tw:bg-sunk' })
    return main.render(renderArguments.slots.default.render())
  }
}
