import { BaseComponent, html, nothing } from '../../lib/ui_framework/index.js'
import { CheckboxComponent } from './checkbox_component.js'
import { InlineMessageComponent } from './inline_message_component.js'
import { TextComponent } from './text_component.js'

/**
 * A set of checkboxes that answer one question: a `<fieldset>` with a
 * `<legend>` (or `aria-labelledby` pointing at a label the view already
 * shows), the checkboxes in a column or a row, and a caption and a
 * validation message under them, linked to the fieldset with
 * `aria-describedby`. Every word comes from the caller.
 *
 * The checkboxes' native `change` events bubble to the group, whose `change`
 * action receives them: `event.target` is the box that changed.
 *
 * @example
 * CheckboxGroup.render({
 *   slots: {
 *     label: 'Formats',
 *     checkboxes: [
 *       { values: { value: 'pdf', checked: true }, slots: { default: 'PDF' } },
 *       { values: { value: 'epub' }, slots: { default: 'EPUB' } }
 *     ],
 *     validation: { variant: 'danger', slots: { default: 'Choose at least one format.' } }
 *   },
 *   actions: { change: this.boundMethodToChildComponent('formatsChanged') }   // event.target is the box that changed
 * })
 */
export class CheckboxGroupComponent extends BaseComponent {
  static {
    this.defaultTag('fieldset', { allowed: ['fieldset'] })
    this.classes('tw:m-0 tw:p-0 tw:border-0 tw:min-w-0 tw:flex tw:flex-col tw:gap-1.5')
    // No look on the fieldset itself: direction lays out the list of boxes, and inactive is each box's.
    this.variants('direction', { vertical: '', horizontal: '' }, { default: 'vertical' })
    this.variants('inactive', { false: '', true: '' }, { default: false })
    this.rendersOne('label')
    this.rendersOne('caption')
    this.rendersOne('validation', { component: InlineMessageComponent })
    this.rendersMany('checkboxes', { component: CheckboxComponent, required: true })
    // the caption's and the message's ids, built from the element's id: the caller's or the generated one
    this.aria({
      describedby: ({ id, slots }) => [slots.caption.hasContent && `${id}-caption`, slots.validation.hasContent && `${id}-validation`]
        .filter(Boolean).join(' ') || null
    })
    this.actions({ change: 'change' })

    this.validates('mustHaveALabelOrALabelledby')
  }

  /**
   * The group must say what question its boxes answer: a legend, or a visible label it points to.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveALabelOrALabelledby ({ slots, aria }) {
    return Boolean(slots.label.hasContent || aria?.labelledby)
  }

  /**
   * The legend, the boxes, then the caption and the message. The boxes sit in
   * a div of their own, since a legend is not a flex item in every browser;
   * the horizontal look is behind the fieldset's data-direction.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    // a flex legend, so the Text's line alone sets its height
    const legend = this.slots.label.hasContent && this.htmlTag('legend', { classes: 'tw:flex tw:p-0 tw:mb-2' })
    const boxes = this.htmlTag('div', {
      classes: 'tw:flex tw:flex-col tw:gap-2.5 tw:[[data-direction=horizontal]>&]:flex-row ' +
        'tw:[[data-direction=horizontal]>&]:flex-wrap tw:[[data-direction=horizontal]>&]:gap-3'
    })
    const caption = this.slots.caption.hasContent &&
      TextComponent.render({ tag: 'p', id: `${this.id}-caption`, font: 'ui', size: 'small', tone: 'muted', slots: { default: this.slots.caption.render() } })
    // An inactive group makes every box inactive; otherwise each box keeps its own. lit reuses the boxes by
    // position and a box keeps the state the user gave it, so a caller must not reorder or filter them.
    const checkboxes = this.slots.checkboxes.map(checkbox => checkbox.render(this.inactive ? { inactive: true } : {}))
    return html`
      ${legend ? legend.render(TextComponent.render({ font: 'ui', weight: 'semibold', slots: { default: this.slots.label.render() } })) : nothing}
      ${boxes.render(checkboxes)}
      ${caption || nothing}
      ${this.slots.validation.render({ id: `${this.id}-validation` })}`
  }

  /** The change action's own method, before the caller's: nothing to do, each box keeps its own state. */
  change () {}
}
