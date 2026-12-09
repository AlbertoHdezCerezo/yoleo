import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { TextComponent } from './text_component.js'

/** The item's role, by its group's kind of choice. */
const ROLES = { none: 'menuitem', single: 'menuitemradio', multiple: 'menuitemcheckbox' }

/**
 * One item of a Menu: an action, or a choice of one or several, with an
 * optional icon, a description under the label and a count at the right.
 * Only used through a MenuGroup's `items` slot, which sets its `selection`.
 *
 * A real `<button>` out of the Tab order (`tabindex="-1"`): the menu moves
 * focus between its items with the arrows, and Enter and Space click it.
 * Inactive items stay focusable (`aria-disabled`), say why in their
 * description, and never run the caller's `select`.
 *
 * @example
 * // in a MenuGroup's items
 * { variant: 'danger', slots: { default: 'Remove from the list…', leadingVisual: { values: { name: 'trash' } } },
 *   actions: { select: this.boundMethodToChildComponent('askToRemove') } }
 * { values: { selected: true }, data: { state: 'failed' }, slots: { default: 'Failed', trailingText: '1' },
 *   actions: { select: this.boundMethodToChildComponent('toggleState') } }   // event.currentTarget.dataset.state
 */
export class MenuItemComponent extends BaseComponent {
  static {
    this.defaultTag('button', { allowed: ['button'] })
    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: IconComponent })
    this.rendersOne('description')
    this.rendersOne('trailingText')
    this.value('selected', StimulusValueTypes.Boolean)
    // set by its MenuGroup only
    this.value('selection', StimulusValueTypes.String, { default: 'none', in: Object.keys(ROLES) })
    this.attribute({ type: 'button', tabindex: '-1', role: ({ selection }) => ROLES[selection] })
    this.aria({
      checked: ({ selection, selected }) => (selection === 'none' ? null : selected),
      disabled: ({ inactive }) => inactive || null
    })
    this.classes('tw:flex tw:items-start tw:gap-2.5 tw:w-full tw:px-3 tw:py-2 tw:bg-transparent tw:border-0 tw:text-left ' +
      'tw:font-ui tw:text-sm tw:leading-5 tw:cursor-pointer ' +
      'tw:focus-visible:outline tw:focus-visible:outline-edge tw:focus-visible:-outline-offset-2')
    // the fill under the pointer or the keyboard: focus wins over hover, so the two never apply together
    this.variants('variant', {
      default: 'tw:text-ink tw:focus:bg-sunk tw:not-focus:hover:bg-sunk',
      danger: 'tw:text-danger tw:focus:bg-danger-tint tw:not-focus:hover:bg-danger-tint'
    }, { default: 'default' })
    // behind its own data attribute, so it wins over the variant's plain text colour
    this.variants('inactive', {
      false: '',
      true: 'tw:data-[inactive=true]:text-hint tw:data-[inactive=true]:cursor-not-allowed'
    }, { default: false })
    this.actions({ select: 'click' })
    this.validates('inactiveMustSayWhy', 'choicesHaveNoLeadingVisual')
  }

  /**
   * An unavailable item says why in its description.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static inactiveMustSayWhy ({ inactive, slots }) {
    return !inactive || slots.description.hasContent
  }

  /**
   * In a group of choices, the check or the checkbox is the item's visual.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static choicesHaveNoLeadingVisual ({ selection, slots }) {
    return selection === 'none' || !slots.leadingVisual.hasContent
  }

  /**
   * The visual its group's kind of choice draws, then the label with the
   * description under it, then the count.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    // Named by everything it shows, so its visible words are all in its name (axe's label-content-name-mismatch);
    // the label's id lets the menu's type-ahead read the label alone.
    return html`
      ${MenuItemComponent.visualFor(this)}
      <span class="tw:flex tw:flex-col tw:min-w-0 tw:flex-1">
        ${this.htmlTag('span', { id: `${this.id}-label`, classes: 'tw:truncate' }).render(this.slots.default.render())}
        ${this.slots.description.hasContent ? TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', slots: { default: this.slots.description.render() } }) : nothing}
      </span>
      ${this.slots.trailingText.hasContent
        ? TextComponent.render({ font: 'ui', size: 'small', tone: 'hint', tabular: true, classes: 'tw:ml-auto tw:pl-4', slots: { default: this.slots.trailingText.render() } })
        : nothing}`
  }

  /**
   * Which visual is drawn is the group's kind of choice; its look reads the
   * item's own aria-checked and aria-disabled, so no class is chosen per item.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown} the leading icon, the check of a single choice, or the checkbox of a multiple one
   */
  static visualFor (item) {
    const { selection, slots } = item
    if (selection === 'single') {
      return IconComponent.render({ values: { name: 'check' }, classes: 'tw:mt-0.5 tw:invisible tw:[[aria-checked=true]>&]:visible' })
    }
    if (selection === 'multiple') {
      // the checkbox's look, drawn: a menu item holds no input
      return item.htmlTag('span', {
        aria: { hidden: true },
        classes: 'tw:shrink-0 tw:size-4.5 tw:mt-px tw:border tw:bg-center tw:bg-no-repeat tw:bg-surface tw:border-edge ' +
          // as Checkbox: the tick whenever checked, on ink, or on hint when inactive; an inactive empty box on the page colour
          'tw:[[aria-checked=true]>&]:bg-(image:--yo-check-image) ' +
          'tw:[[aria-checked=true]:not([aria-disabled=true])>&]:bg-ink tw:[[aria-checked=true][aria-disabled=true]>&]:bg-hint ' +
          'tw:[[aria-checked=false][aria-disabled=true]>&]:bg-page tw:[[aria-disabled=true]>&]:border-line'
      }).render()
    }
    return slots.leadingVisual.hasContent ? slots.leadingVisual.render({ classes: 'tw:mt-0.5' }) : nothing
  }

  /**
   * The select action's own method, before the caller's: an inactive item
   * stops the click there. An action or a single choice closes its menu
   * first, so focus is back on the trigger before the caller opens a
   * dialog; a multiple choice leaves it open for the next tick.
   *
   * @param {MouseEvent} event
   */
  select (event) {
    if (this.inactiveValue) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    if (this.selectionValue !== 'multiple') this.dispatch('close')
  }
}
