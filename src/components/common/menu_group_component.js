import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { EyebrowComponent } from './eyebrow_component.js'
import { MenuItemComponent } from './menu_item_component.js'

/**
 * A group of a Menu's items, with an optional title in small caps, which
 * also names it. Its `selectionVariant` makes its items actions, one choice
 * (a check) or several (a checkbox). Only used through a Menu's `groups`
 * slot, which draws a divider between two groups.
 *
 * Its element adds no role (`role="none"`): a titled group's items sit in a
 * `role="group"` named by the title, an untitled group's straight in the menu.
 *
 * @example
 * // in a Menu's groups
 * { values: { selectionVariant: 'single' }, slots: { title: 'When', items: [
 *   { values: { selected: true }, slots: { default: 'Any time' }, actions: { select: this.boundMethodToChildComponent('setWhen') } },
 *   { values: { selected: false }, slots: { default: 'Last 7 days' }, actions: { select: this.boundMethodToChildComponent('setWhen') } }
 * ] } }
 */
export class MenuGroupComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.attribute({ role: 'none' })
    this.classes('tw:flex tw:flex-col')
    this.rendersOne('title')
    this.rendersMany('items', { component: MenuItemComponent, required: true })
    this.value('selectionVariant', StimulusValueTypes.String, { default: 'none', in: ['none', 'single', 'multiple'] })
  }

  /**
   * The items, placed by position, each told the group's kind of choice;
   * under the title, inside a group it names.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const items = this.slots.items.map(item => item.render({ values: { selection: this.selectionVariant } }))
    if (!this.slots.title.hasContent) return html`${items}`
    const titleId = `${this.id}-title`
    // hidden itself: screen readers hear it once, as the group's name
    const title = EyebrowComponent.render({
      id: titleId,
      aria: { hidden: true },
      classes: 'tw:block tw:px-3 tw:pt-2.5 tw:pb-1',
      slots: { default: this.slots.title.render() }
    })
    const group = this.htmlTag('div', { attributes: { role: 'group' }, aria: { labelledby: titleId }, classes: 'tw:flex tw:flex-col' })
    return html`${title}${group.render(items)}`
  }
}
