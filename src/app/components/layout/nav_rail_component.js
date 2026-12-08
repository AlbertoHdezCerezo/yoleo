import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { AvatarComponent } from '../../../lib/ui_framework/components/avatar_component.js'
import { ButtonComponent, BUTTON_SIZES } from '../../../lib/ui_framework/components/button_component.js'
import { CloudStatusIndicatorComponent } from './cloud_status_indicator_component.js'
import { NavRailItemComponent } from './nav_rail_item_component.js'

/** The profile ButtonComponent is a square the rail's width, like the items: its whole medium size gives way. */
const RAIL_BUTTON = { [BUTTON_SIZES.medium]: false, 'tw:shrink-0 tw:w-full tw:h-14': true }

/**
 * The 56px navigation on the left of the popup and the side panel, a
 * column of 56px squares with nothing between them. From top to bottom:
 * the user's avatar, in a button that opens the profile, a short rule, the
 * sections as NavRailItems, and the cloud status at the very bottom. The
 * avatar is the only way to the profile: the rail has no profile item.
 *
 * A `<nav>` named by `label`. The avatar's button is named by
 * `profileLabel`, which its Tooltip shows, followed by the initials the
 * avatar shows, if any (WCAG 2.5.3); pressing it runs the caller's
 * `openProfile`. Which section is current, and the counts, come from the view.
 *
 * @example
 * NavRail.render({
 *   values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
 *   actions: { openProfile: this.boundMethodToChildComponent('openProfile') },
 *   slots: {
 *     avatar: { values: { name: profile.displayName } },
 *     items: [
 *       { values: { label: 'New download', icon: 'plus' }, attributes: { href: '#new-download' } },
 *       { values: { label: 'Downloads', icon: 'list', count: 4 }, current: true, attributes: { href: '#downloads' } }
 *     ],
 *     cloudStatus: { values: { state: this.cloudState, label: this.cloudLabel }, actions: { check: this.boundMethodToChildComponent('checkConnection') } }
 *   }
 * })
 */
export class NavRailComponent extends BaseComponent {
  static {
    this.defaultTag('nav', { allowed: ['nav'] })
    this.classes('tw:shrink-0 tw:w-14 tw:flex tw:flex-col tw:items-center tw:bg-surface tw:border-r tw:border-line')

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('profileLabel', StimulusValueTypes.String, { default: '' })

    this.rendersOne('avatar', { component: AvatarComponent, required: true })
    this.rendersMany('items', { component: NavRailItemComponent, required: true })
    this.rendersOne('cloudStatus', { component: CloudStatusIndicatorComponent, required: true })

    this.aria({ label: ({ label }) => label })
    this.actions({ openProfile: 'yo-layout--nav-rail:open-profile' })

    this.validates('labelMustBeGiven', 'profileLabelMustBeGiven')
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label.trim() !== ''
  }

  /**
   * The avatar's button shows no words: `profileLabel` names it.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static profileLabelMustBeGiven ({ profileLabel }) {
    return profileLabel.trim() !== ''
  }

  /**
   * The profile button, the rule, the items, and the cloud status pushed to
   * the bottom. The sections never change order and keep no state, so lit
   * reusing the items by position needs no repeat().
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { items, cloudStatus } = this.slots
    return html`
      ${NavRailComponent.profileButton(this)}
      <span class="tw:shrink-0 tw:w-7 tw:h-px tw:bg-line" aria-hidden="true"></span>
      ${items.map(item => item.render())}
      ${cloudStatus.render({ placement: 'rail', classes: 'tw:mt-auto' })}`
  }

  /**
   * The avatar in a square invisible Button, named by `profileLabel` and
   * the initials the avatar shows, with the label in its Tooltip to the
   * right. The avatar's own name is not read: the button's name replaces
   * it. With a picture there are no initials, and the missing id adds
   * nothing to the name. Button ignores clicks on its tooltip.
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
      classes: RAIL_BUTTON,
      // a label tooltip names the button, rather than describing it
      aria: { labelledby: `${buttonId}-tooltip-bubble ${avatarId}-initials`, describedby: null },
      slots: {
        default: renderArguments.slots.avatar.render({ id: avatarId, size: 'mediumLarge' }),
        tooltip: { values: { type: 'label', direction: 'e' }, slots: { default: renderArguments.profileLabel } }
      },
      actions: { press: renderArguments.boundMethodToChildComponent('requestOpenProfile') }
    })
  }

  /**
   * The avatar button's press: fires NavRail's own `open-profile` event,
   * which the `openProfile` action listens to, so the caller's method runs
   * for that button and never for a click elsewhere on the rail.
   */
  requestOpenProfile () {
    this.dispatch('open-profile')
  }

  /** The openProfile action's own method, before the caller's: nothing to do, the view opens the profile. */
  openProfile () {}
}
