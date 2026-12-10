import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { BUTTON_SIZES, ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'

/** The arrow drawn when the caller names no icon: it points at the summary, and turns down while open. */
const TURNING_ICON = 'arrow-right'

/**
 * Switched off on the trigger: Button's size, so the row sets its own height and spacing; its single line and
 * tight leading, so a long summary wraps; and its centring, so the words sit at the start and the icon at the end.
 */
const TRIGGER_SWITCHED_OFF = {
  [BUTTON_SIZES.medium]: false,
  'tw:whitespace-nowrap': false,
  'tw:leading-none': false,
  'tw:justify-center': false
}

/**
 * A summary that opens and closes its content: a heading (`h2`–`h6`, by the
 * page's outline) holding a real `<button>` with `aria-expanded`, and the
 * content after it, `hidden` while closed, which the button points at with
 * `aria-controls`. Enter or Space on the button, or a click, opens or closes
 * it; the focus stays on the button.
 *
 * Large is a question with its answer (About's "Questions people ask"), in
 * the content font at a heading's size. Medium is a row of the interface,
 * such as the phones' "On this page" menu. The icon after the summary is an
 * arrow that turns down while open, unless the caller names one of its own
 * (the menu's `text` lines), which stays still.
 *
 * It opens and closes itself and dispatches `toggle` with `detail.open`. In
 * a DisclosureGroup, which keeps one open at a time, the group listens.
 *
 * @example
 * Webpage.Disclosure.render({
 *   values: { level: 3 },
 *   slots: { summary: 'Is YoLeo made by reMarkable?', default: Text.render({ tag: 'p', slots: { default: 'No. …' } }) }
 * })
 * Webpage.Disclosure.render({
 *   size: 'medium',
 *   values: { level: 2, icon: 'text' },
 *   slots: { summary: 'On this page', default: sectionLinks }
 * })
 */
export class DisclosureComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // the look is the trigger's and the content's, drawn in the template by size
    this.variants('size', { large: '', medium: '' }, { default: 'large' })
    this.value('open', StimulusValueTypes.Boolean, { default: false })
    // the heading's level, by the page's outline
    this.value('level', StimulusValueTypes.Number, { default: 3, in: [2, 3, 4, 5, 6] })
    // an icon of the set that stays still; empty draws the turning arrow
    this.value('icon', StimulusValueTypes.String, { default: '' })
    this.rendersOne('summary', { required: true })
    this.rendersOne('default', { required: true })
    this.actions({ toggle: 'yo-webpage--disclosure:toggle' })
  }

  static template () {
    const contentId = `${this.id}-content`
    const turning = this.icon === ''
    const trigger = ButtonComponent.render({
      variant: 'invisible',
      block: true,
      classes: [TRIGGER_SWITCHED_OFF, {
        // large takes the heading's font and size, which the button would otherwise set to the interface's
        'tw:font-ui': this.size !== 'large',
        'tw:justify-between tw:gap-3 tw:text-left': true,
        'tw:py-4.5': this.size === 'large',
        'tw:h-12': this.size === 'medium'
      }],
      aria: { expanded: this.open, controls: contentId },
      slots: {
        default: this.size === 'large'
          ? this.slots.summary.render()
          : TextComponent.render({ font: 'ui', weight: 'semibold', slots: { default: this.slots.summary.render() } }),
        trailingVisual: {
          values: { name: turning ? TURNING_ICON : this.icon },
          classes: { 'tw:transition-transform tw:motion-reduce:transition-none': turning, 'tw:rotate-90': turning && this.open }
        }
      },
      actions: { press: this.boundMethodToChildComponent('requestToggle') }
    })
    const tag = `h${this.level}`
    const heading = this.size === 'large'
      ? HeadingComponent.render({ tag, size: 'small', slots: { default: trigger } })
      : this.htmlTag(tag, { classes: 'tw:m-0' }).render(trigger)
    const content = this.htmlTag('div', {
      id: contentId,
      attributes: { hidden: !this.open },
      classes: { 'tw:pb-4.5': this.size === 'large', 'tw:pb-3': this.size === 'medium' }
    })
    return html`${heading}${content.render(this.slots.default.render())}`
  }

  /** The trigger's press: opens or closes the content, then tells whoever listens. */
  requestToggle () {
    this.openValue = !this.openValue
    this.dispatch('toggle', { detail: { open: this.openValue } })
  }

  /** The toggle action's own method, before the caller's: nothing to do, requestToggle() opened or closed it. */
  toggle () {}
}
