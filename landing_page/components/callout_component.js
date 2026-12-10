import { BaseComponent, html, nothing } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'

/** Words on the ink fill: Text and Eyebrow draw their own tone, switched off for the bubble's. */
const ON_INK = { 'tw:text-ink': false, 'tw:text-on-ink': true }

/**
 * A bubble in ink that points at part of the page and explains it, one step
 * of a guided tour at a time: a step count, a title, a line of text and an
 * action, a Button (a `<button>`, or an `<a>` that looks like one) that
 * moves the tour on. Every word comes from the caller.
 *
 * Unlike Tooltip, it is always shown, and placed by the caller: on wider
 * screens the caller sets it beside its target (`tw:md:absolute` and its
 * offsets), with the arrow on the side facing it, 20px from the top, or
 * on top, 20px from the left, when it sits under its target. On
 * phones (below `md`) it sits in the flow under its target, full width, and
 * the arrow points up at it.
 *
 * It is a group named by its step count and title, so a screen reader
 * entering it hears which step it is; its action is an ordinary control in
 * the Tab order.
 *
 * @example
 * Webpage.Callout.render({
 *   arrow: 'left',
 *   classes: 'tw:md:absolute tw:md:left-110 tw:md:top-63',
 *   slots: {
 *     step: 'Step 2 of 5',
 *     title: 'The card opens where you read',
 *     default: 'YoLeo reads the document first: its title, size and pages.',
 *     action: { slots: { default: 'Next' }, actions: { press: this.boundMethodToChildComponent('next') } }
 *   }
 * })
 */
export class CalloutComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:group/callout tw:relative tw:box-border tw:px-3.5 tw:py-2.5 tw:bg-ink tw:text-on-ink ' +
      'tw:font-ui tw:text-sm tw:leading-5 tw:text-left tw:md:w-80')
    // the side of the bubble the arrow sits on, facing the target; drawn in the template, behind data-arrow
    this.variants('arrow', { left: '', right: '', up: '' }, { default: 'left' })
    this.rendersOne('step')
    this.rendersOne('title', { required: true })
    this.rendersOne('default', { required: true })
    this.rendersOne('action', { component: ButtonComponent })
    this.attribute({ role: 'group' })
    this.aria({ labelledby: ({ id, slots }) => (slots.step.hasContent ? `${id}-step ${id}-title` : `${id}-title`) })
  }

  /**
   * The arrow, the step count, the title, the text and the action, one under the other.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { step, title, default: text, action } = this.slots
    // A square turned 45°, half out of the bubble: up on phones, on the side facing the target from md.
    const arrow = this.htmlTag('span', {
      aria: { hidden: true },
      classes: 'tw:absolute tw:size-3 tw:bg-ink tw:rotate-45 tw:max-md:-top-1.5 tw:max-md:left-5 ' +
        'tw:md:group-data-[arrow=left]/callout:top-5 tw:md:group-data-[arrow=left]/callout:-left-1.5 ' +
        'tw:md:group-data-[arrow=right]/callout:top-5 tw:md:group-data-[arrow=right]/callout:-right-1.5 ' +
        'tw:md:group-data-[arrow=up]/callout:-top-1.5 tw:md:group-data-[arrow=up]/callout:left-5'
    })
    return html`
      ${arrow.render()}
      ${step.hasContent
        ? EyebrowComponent.render({
            tag: 'p',
            id: `${this.id}-step`,
            classes: { 'tw:text-hint': false, 'tw:text-on-ink': true, 'tw:opacity-80': true },
            slots: { default: step.render() }
          })
        : nothing}
      ${TextComponent.render({
        tag: 'p',
        id: `${this.id}-title`,
        weight: 'semibold',
        classes: { ...ON_INK, 'tw:mt-0.5': true },
        slots: { default: title.render() }
      })}
      ${TextComponent.render({
        tag: 'p',
        font: 'ui',
        size: 'mediumSmall',
        classes: { ...ON_INK, 'tw:mt-0.5': true, 'tw:opacity-85': true },
        slots: { default: text.render() }
      })}
      ${action.hasContent ? html`<div class="tw:mt-2.5">${action.render({ size: 'small' })}</div>` : nothing}`
  }
}
