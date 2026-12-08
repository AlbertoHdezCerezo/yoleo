import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { AvatarComponent } from '../../../lib/ui_framework/components/avatar_component.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { CloudStatusIndicatorComponent } from './cloud_status_indicator_component.js'
import { TopBarTabComponent } from './top_bar_tab_component.js'

/** The profile ButtonComponent is a 40px square, the cloud status's size: its whole medium size gives way. */
const PROFILE_BUTTON = { [BUTTON_SIZES.medium]: false, 'tw:size-10': true }

/** The wordmark is 18px: Text's large size, one step up, here only. */
const WORDMARK_SIZE = { 'tw:text-base tw:leading-[26px]': false, 'tw:text-lg': true }

/** The product's name, never translated, as AppFooter shows it. */
const WORDMARK = 'YoLeo'

/**
 * The Manager's navigation across the top: the YoLeo wordmark, the five
 * sections as labelled tabs, then, at the far end, the cloud status and the
 * user's avatar, which opens the profile. During set-up (`mode: 'setup'`)
 * there is nowhere to go yet: it shows only the wordmark, the set-up title
 * and a "Help with set-up" link at the end.
 *
 * The bar is a `<nav>` named by `label`. The avatar sits in a button named
 * by `profileLabel`, shown in its tooltip; pressing it fires `openProfile`
 * for the view to open the profile.
 *
 * @example
 * // the sections (Dm01)
 * TopBar.render({
 *   values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
 *   actions: { openProfile: this.boundMethodToChildComponent('openProfile') },
 *   slots: {
 *     tabs: [
 *       { values: { label: 'New download', icon: 'plus' }, attributes: { href: '#new-download' } },
 *       { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } }
 *     ],
 *     cloudStatus: { values: { state: this.cloudState, label: this.cloudLabel }, actions: { check: this.boundMethodToChildComponent('checkConnection') } },
 *     avatar: { values: { name: profile.displayName } }
 *   }
 * })
 *
 * @example
 * // set-up (PairP3)
 * TopBar.render({
 *   mode: 'setup',
 *   values: { label: 'YoLeo' },
 *   slots: { setupTitle: 'Set up', help: { attributes: { href: helpUrl }, slots: { default: 'Help with set-up' } } }
 * })
 */
export class TopBarComponent extends BaseComponent {
  static {
    this.defaultTag('nav', { allowed: ['nav'] })
    this.classes('tw:h-14 tw:shrink-0 tw:px-6 tw:flex tw:items-center tw:gap-6 tw:bg-surface tw:border-b tw:border-line ' +
      'tw:font-ui tw:text-sm tw:font-medium tw:text-ink')
    // which parts show; the bar looks the same in both
    this.variants('mode', { sections: '', setup: '' }, { default: 'sections' })

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('profileLabel', StimulusValueTypes.String, { default: '' })
    this.aria({ label: ({ label }) => label })

    // sections
    this.rendersMany('tabs', { component: TopBarTabComponent })
    // CloudStatusIndicator options without the placement: the bar adds it
    this.rendersOne('cloudStatus', { component: CloudStatusIndicatorComponent })
    this.rendersOne('avatar', { component: AvatarComponent })
    // setup
    this.rendersOne('setupTitle')
    this.rendersOne('help', { component: LinkComponent })

    this.actions({ openProfile: 'yo-layout--top-bar:open-profile' })

    this.validates('labelMustBeGiven', 'sectionsNeedTabsCloudStatusAndAvatar', 'sectionsNeedAProfileLabel', 'setupNeedsATitleAndHelp')
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label.trim() !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static sectionsNeedTabsCloudStatusAndAvatar ({ mode, slots }) {
    return mode !== 'sections' || (slots.tabs.length > 0 && slots.cloudStatus.hasContent && slots.avatar.hasContent)
  }

  /**
   * The avatar's button has no words of its own: `profileLabel` names it.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static sectionsNeedAProfileLabel ({ mode, profileLabel }) {
    return mode !== 'sections' || profileLabel.trim() !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static setupNeedsATitleAndHelp ({ mode, slots }) {
    return mode !== 'setup' || (slots.setupTitle.hasContent && slots.help.hasContent)
  }

  /**
   * The wordmark, then the mode's parts.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const wordmark = TextComponent.render({ size: 'large', weight: 'semibold', classes: WORDMARK_SIZE, slots: { default: WORDMARK } })
    return html`${wordmark}${this.mode === 'setup' ? TopBarComponent.setupParts(this) : TopBarComponent.sectionParts(this)}`
  }

  /**
   * The tabs in order, then the cloud status and the profile button pushed
   * to the end.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static sectionParts (renderArguments) {
    const { tabs, cloudStatus } = renderArguments.slots
    // Tabs keep no state of their own, so lit reusing them by position needs no repeat().
    return html`
      ${tabs.map(tab => tab.render())}
      ${cloudStatus.render({ placement: 'topBar', classes: 'tw:ml-auto' })}
      ${TopBarComponent.profileButton(renderArguments)}`
  }

  /**
   * The avatar, 36px as drawn, in an invisible 40px button, the same size
   * as the cloud status. The button is named by `profileLabel`, shown in its
   * tooltip, then by the initials it shows, so a voice user can say what
   * they see (WCAG 2.5.3): "Profile and preferences AH". A picture or the
   * plain figure shows no letters, and the missing id adds nothing.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static profileButton (renderArguments) {
    const buttonId = `${renderArguments.id}-profile`
    const avatarId = `${renderArguments.id}-avatar`
    return ButtonComponent.render({
      id: buttonId,
      variant: 'invisible',
      classes: PROFILE_BUTTON,
      // a label tooltip names the button, rather than describing it
      aria: { labelledby: `${buttonId}-tooltip-bubble ${avatarId}-initials`, describedby: null },
      slots: {
        default: renderArguments.slots.avatar.render({ id: avatarId, size: 'mediumLarge' }),
        // at the bar's far end, so it opens below, lined up on its right edge
        tooltip: { values: { type: 'label', direction: 'sw' }, slots: { default: renderArguments.profileLabel } }
      },
      actions: { press: renderArguments.boundMethodToChildComponent('requestOpenProfile') }
    })
  }

  /**
   * The set-up title, muted, after the wordmark, and the help link at the end.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static setupParts ({ slots }) {
    return html`
      ${TextComponent.render({ font: 'ui', tone: 'muted', weight: 'medium', slots: { default: slots.setupTitle.render() } })}
      ${slots.help.render({ variant: 'muted', classes: 'tw:ml-auto' })}`
  }

  /** The profile button's press: fires the bar's own `open-profile` event. ButtonComponent ignores clicks on its tooltip. */
  requestOpenProfile () {
    this.dispatch('open-profile')
  }

  /** The openProfile action's own method, before the caller's: nothing to do, the view opens the profile. */
  openProfile () {}
}
