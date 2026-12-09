import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonController } from './button_controller.js'
import { HeadingController } from './heading_controller.js'
import { IconController } from './icon_controller.js'
import { TextController } from './text_controller.js'

/** The HeadingController size each blank slate size asks for, as on the sheet. */
const HEADING_SIZES = { narrow: 'xsmall', normal: 'small', spacious: 'medium' }

/** The visual is a medium IconController, whatever the caller passes, drawn larger and with a lighter stroke. */
const VISUAL_CLASSES = { 'tw:size-4': false, 'tw:[stroke-width:1.5]': false, 'tw:size-10': true, 'tw:[stroke-width:1.25]': true }

/**
 * Explains why a place is empty and what to do next: an optional 40px icon
 * with no frame, a heading, an optional muted description, and at most one
 * primary and one secondary action. Every text comes from the caller.
 *
 * The heading is a real heading (`h2` by default, `headingTag` to fit the
 * page's outline), so screen reader users find the empty state by heading.
 * The icon is decoration: the heading says what it shows, and an error says
 * so in words as well as in red. It is not a live region: a view that
 * filters a list down to nothing announces it once through its own status.
 * When one of its buttons makes it disappear, the view moves the focus.
 *
 * The actions are Buttons; the blank slate sets their variant and size
 * itself (small primary, small default), replacing any the caller passes.
 *
 * @example
 * // nothing yet
 * Blankslate.render({
 *   slots: {
 *     visual: { values: { name: 'download-tray' } },
 *     heading: 'No downloads yet',
 *     description: 'Documents you send to your reMarkable show up here, with their progress.',
 *     primaryAction: { slots: { default: 'New download' }, actions: { press: this.boundMethodToChildComponent('newDownload') } }
 *   }
 * })
 *
 * @example
 * // couldn't load: the icon turns red, and there is always a way to try again
 * Blankslate.render({
 *   variant: 'danger',
 *   slots: { visual: { values: { name: 'cloud-off' } }, heading: 'Your documents could not load', primaryAction: 'Try again' }
 * })
 */
export class BlankslateController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:items-center tw:text-center tw:gap-3 tw:mx-auto')
    this.variants('size', {
      narrow: 'tw:max-w-[360px] tw:px-6 tw:py-8',
      normal: 'tw:px-8 tw:py-12',
      spacious: 'tw:px-8 tw:py-20'
    }, { default: 'normal' })
    // The visual's colour: its holder inherits it (Heading, Text and the Buttons set their own).
    this.variants('variant', { default: 'tw:text-ink-muted', danger: 'tw:text-danger' }, { default: 'default' })
    this.variants('border', { false: '', true: 'tw:border tw:border-dashed tw:border-ink-muted' }, { default: false })
    this.value('headingTag', StimulusValueTypes.String, { default: 'h2', in: ['h2', 'h3', 'h4'] })

    this.rendersOne('visual', { component: IconController })
    this.rendersOne('heading', { required: true })
    this.rendersOne('description')
    this.rendersOne('primaryAction', { component: ButtonController })
    this.rendersOne('secondaryAction', { component: ButtonController })
  }

  static template () {
    const { visual, heading, description, primaryAction, secondaryAction } = this.slots
    const narrow = this.size === 'narrow'
    const visualHolder = visual && this.htmlTag('span', { classes: 'tw:flex tw:items-center tw:justify-center tw:mb-1' })
    const actions = (primaryAction || secondaryAction) &&
      this.htmlTag('div', { classes: 'tw:flex tw:flex-wrap tw:justify-center tw:gap-3' })
    return html`
      ${visualHolder ? visualHolder.render(visual.render({ size: 'medium', classes: VISUAL_CLASSES })) : nothing}
      ${HeadingController.render({ tag: this.headingTag, size: HEADING_SIZES[this.size], slots: { default: heading } })}
      ${description
        ? TextController.render({
          tag: 'p',
          tone: 'muted',
          size: narrow ? 'small' : 'medium',
          classes: 'tw:max-w-[380px]',
          slots: { default: description }
        })
        : nothing}
      ${actions
        ? actions.render(html`
          ${primaryAction ? primaryAction.render({ variant: 'primary', size: 'small' }) : nothing}
          ${secondaryAction ? secondaryAction.render({ variant: 'default', size: 'small' }) : nothing}`)
        : nothing}`
  }
}
