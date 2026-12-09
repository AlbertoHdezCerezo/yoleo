import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * The panel of one UnderlineNav tab: a `role="tabpanel"` holding what the
 * tab shows, labelled by its tab and hidden unless that tab is selected.
 * Only ever used through UnderlineNav's `panels` slot, which gives it its
 * id, its tab (`aria-labelledby`) and whether it is shown.
 *
 * It is a Tab stop of its own, as in the WAI-ARIA tabs pattern, so the
 * keyboard reaches its content right after the tabs even when that content
 * starts with text.
 *
 * @example
 * // through UnderlineNav's panels slot
 * UnderlineNav.render({
 *   values: { label: 'Download' },
 *   slots: { tabs: [{ slots: { default: 'Attempts' } }], panels: [{ slots: { default: attemptCards } }] }
 * })
 */
export class UnderlineNavPanelComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.attribute({
      role: 'tabpanel',
      tabindex: 0,
      hidden: ({ shown }) => !shown
    })
    this.classes('tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-edge')
    // set by UnderlineNav only: whether its tab is the selected one
    this.value('shown', StimulusValueTypes.Boolean, { default: false })
    this.rendersOne('default', { required: true })
  }

  static template () {
    return html`${this.slots.default.render()}`
  }
}
