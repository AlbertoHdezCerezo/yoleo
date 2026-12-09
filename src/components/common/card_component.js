import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { HeadingComponent } from './heading_component.js'

/**
 * @param {Record<string, unknown> | undefined} aria the caller's ARIA attributes
 * @returns {boolean} whether the caller gave the card a name of its own
 */
const namedByTheCaller = (aria) => Boolean(aria?.label || aria?.labelledby)

/**
 * A container for what belongs to one thing: an optional header (a title
 * and one trailing item), a body and an optional footer for actions,
 * inside a 1px gray line. It is never clickable, so it has no ink edge and
 * no shadow. The padding applies to header, body and footer alike, so
 * their edges line up.
 *
 * A `div` by default. `section` for a standalone card: a region named by
 * its heading, or by the caller's `aria` when it has none. `li` for a card
 * in a list, so the list adds no landmarks.
 *
 * @example
 * // the set-up wizard: one card per step, named by its h1 (which is in the body)
 * Card.render({
 *   tag: 'section',
 *   padding: 'spacious',
 *   aria: { labelledby: 'setup-step-heading' },
 *   slots: { default: html`…step indicator, heading, fields…`, footer: html`…Back, Connect…` }
 * })
 *
 * @example
 * Card.render({
 *   tag: 'section',
 *   rule: true,
 *   values: { headingTag: 'h2' },
 *   slots: { heading: 'Stored data', headerTrailing: Counter.render({ values: { count: 3 } }), default: html`…` }
 * })
 */
export class CardComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div', 'section', 'article', 'li'] })
    this.classes('tw:flex tw:flex-col tw:bg-surface tw:text-ink tw:border tw:border-line')
    // The spacing of header, body and footer, read by their classes in the template.
    this.variants('padding', {
      condensed: 'tw:[--yo-card-pad:12px] tw:[--yo-card-gap:8px]',
      normal: 'tw:[--yo-card-pad:16px] tw:[--yo-card-gap:12px]',
      spacious: 'tw:[--yo-card-pad:24px] tw:[--yo-card-gap:16px]'
    }, { default: 'normal' })
    this.variants('rule', { false: '', true: 'tw:border-t-2 tw:border-t-edge' }, { default: false })
    this.value('headingTag', StimulusValueTypes.String, { default: 'h3', in: ['h2', 'h3', 'h4'] })
    this.rendersOne('heading')
    this.rendersOne('headerTrailing')
    this.rendersOne('default', { required: true })
    this.rendersOne('footer')
    // A section with a heading is named by it, unless the caller names it: the framework joins
    // aria-labelledby lists, so the caller's name would otherwise be added to the heading's.
    this.aria({
      labelledby: ({ id, tag, slots, aria }) =>
        (tag === 'section' && slots.heading.hasContent && !namedByTheCaller(aria) ? `${id}-heading` : null)
    })

    this.validates('sectionMustBeNamed', 'headerTrailingNeedsAHeading')
  }

  /**
   * A section is a region, and a region needs a name: its heading, or the caller's.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static sectionMustBeNamed ({ tag, slots, aria }) {
    return tag !== 'section' || slots.heading.hasContent || namedByTheCaller(aria)
  }

  /**
   * The trailing item sits in the header, which only a heading opens.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static headerTrailingNeedsAHeading ({ slots }) {
    return !slots.headerTrailing.hasContent || slots.heading.hasContent
  }

  static template () {
    const header = this.slots.heading.hasContent && this.htmlTag('div', {
      classes: 'tw:flex tw:items-start tw:justify-between tw:gap-4 tw:px-(--yo-card-pad) tw:pt-(--yo-card-pad) tw:pb-(--yo-card-gap)'
    })
    const heading = this.slots.heading.hasContent &&
      HeadingComponent.render({ id: `${this.id}-heading`, tag: this.headingTag, size: 'xsmall', slots: { default: this.slots.heading.render() } })
    // The body has its top padding only as the first section, when there is no header.
    const body = this.htmlTag('div', {
      classes: 'tw:flex tw:flex-col tw:gap-(--yo-card-gap) tw:px-(--yo-card-pad) tw:pb-(--yo-card-pad) tw:first:pt-(--yo-card-pad)'
    })
    const footer = this.slots.footer.hasContent && this.htmlTag('div', {
      classes: 'tw:flex tw:items-center tw:justify-end tw:gap-3 tw:border-t tw:border-line tw:px-(--yo-card-pad) tw:py-(--yo-card-gap)'
    })
    return html`
      ${header ? header.render(html`${heading}${this.slots.headerTrailing.render()}`) : nothing}
      ${body.render(this.slots.default.render())}
      ${footer ? footer.render(this.slots.footer.render()) : nothing}`
  }
}
