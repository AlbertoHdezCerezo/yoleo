import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Avatar from '../common/avatar_controller.js'
import Button, { BUTTON_SIZES } from '../common/button_controller.js'
import CloudStatusIndicator from './cloud_status_indicator_controller.js'
import NavRailItem from './nav_rail_item_controller.js'

/** The avatar is 36px on the rail, as drawn, between Avatar's medium and large: medium, one step up. */
const RAIL_AVATAR = { 'tw:size-8': false, 'tw:size-9': true, 'tw:text-xs': false, 'tw:text-[11px]': true }

/** The profile Button is a square the rail's width, like the items: its whole medium size gives way. */
const RAIL_BUTTON = { [BUTTON_SIZES.medium]: false, 'tw:shrink-0 tw:w-full tw:h-14': true }

/**
 * The 56px navigation on the left of the popup and the side panel, a
 * column of 56px squares with nothing between them. From top to bottom:
 * the user's avatar, in a button that opens the profile, a short rule, the
 * areas as NavRailItems, and the cloud status at the very bottom. The
 * avatar is the only way to the profile: the rail has no profile item.
 *
 * A `<nav>` named by `label`. The avatar's button is named by
 * `profileLabel`, which its Tooltip shows, followed by the initials the
 * avatar shows, if any (WCAG 2.5.3); pressing it runs the caller's
 * `openProfile`. Which area is current, and the counts, come from the view.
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
export default class NavRail extends BaseComponent {
  static {
    this.defaultTag('nav', { allowed: ['nav'] })
    this.classes('tw:shrink-0 tw:w-14 tw:flex tw:flex-col tw:items-center tw:bg-surface tw:border-r tw:border-line')

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('profileLabel', StimulusValueTypes.String, { default: '' })

    this.rendersOne('avatar', { component: Avatar, required: true })
    this.rendersMany('items', { component: NavRailItem, required: true })
    this.rendersOne('cloudStatus', { component: CloudStatusIndicator, required: true })

    this.aria({ label: ({ label }) => label })
    this.actions({ openProfile: 'yo-layout--nav-rail:open-profile' })

    this.validates('labelMustBeGiven', 'profileLabelMustBeGiven')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label.trim() !== ''
  }

  /**
   * The avatar's button shows no words: `profileLabel` names it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static profileLabelMustBeGiven ({ profileLabel }) {
    return profileLabel.trim() !== ''
  }

  /**
   * The profile button, the rule, the items, and the cloud status pushed to
   * the bottom. The areas never change order and keep no state, so lit
   * reusing the items by position needs no repeat().
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { items, cloudStatus } = this.slots
    return html`
      ${NavRail.profileButton(this)}
      <span class="tw:shrink-0 tw:w-7 tw:h-px tw:bg-line" aria-hidden="true"></span>
      ${items}
      ${cloudStatus.render({ placement: 'rail', classes: 'tw:mt-auto' })}`
  }

  /**
   * The avatar in a square invisible Button, named by `profileLabel` and
   * the initials the avatar shows, with the label in its Tooltip to the
   * right. The avatar's own name is not read: the button's name replaces
   * it. With a picture there are no initials, and the missing id adds
   * nothing to the name. Button ignores clicks on its tooltip.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static profileButton (renderArguments) {
    const buttonId = `${renderArguments.id}-profile`
    const avatarId = `${renderArguments.id}-avatar`
    return Button.render({
      id: buttonId,
      variant: 'invisible',
      classes: RAIL_BUTTON,
      // a label tooltip names the button, rather than describing it
      aria: { labelledby: `${buttonId}-tooltip-bubble ${avatarId}-initials`, describedby: null },
      slots: {
        default: renderArguments.slots.avatar.render({ id: avatarId, classes: RAIL_AVATAR }),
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
