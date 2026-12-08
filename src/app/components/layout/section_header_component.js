import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { IconButtonComponent } from '../../../lib/ui_framework/components/icon_button_component.js'
import { MenuComponent } from '../../../lib/ui_framework/components/menu_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** A title wider than the whole bar wraps, even inside a word, rather than being cut. */
const TITLE_WRAP = 'tw:min-w-0 tw:wrap-break-word'

/**
 * The bar on top of every section: the section's title, an optional Back button
 * before it for a drill-in, and the section's buttons and More menu pushed to
 * the end. Small in the popup and the side panel, large in the Manager.
 *
 * It only lays out what the view gives it: which buttons show is the view's
 * state, passed down like any other; in select mode the view passes no
 * buttons and no More menu.
 * The header decides how its children look: small Buttons in the caller's
 * variant, an invisible small IconButton with a chevron for Back, and the
 * More menu's ⋯ trigger, named by `menuLabel`, opening at the end.
 *
 * The title is the page's only `<h1>`. The header is a plain `div`: the
 * frames that place it own the landmarks.
 *
 * @example
 * // Notices, popup (Np01)
 * SectionHeader.render({
 *   values: { menuLabel: 'More' },
 *   slots: {
 *     title: 'Notices',
 *     buttons: [{ variant: 'invisible', slots: { default: 'Mark all as read' }, actions: { press: this.boundMethodToChildComponent('markAllAsRead') } }],
 *     menu: { slots: { groups: [moreGroup] } }
 *   }
 * })
 *
 * @example
 * // Details, popup drill-in (Dp19)
 * SectionHeader.render({
 *   slots: {
 *     title: 'Details and log',
 *     back: { values: { label: 'Back to downloads' }, actions: { press: this.boundMethodToChildComponent('closeDetails') } }
 *   }
 * })
 */
export class SectionHeaderComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // in a pane too narrow for the title and the buttons, the buttons wrap onto a line of their own
    this.classes('tw:shrink-0 tw:flex tw:flex-wrap tw:gap-x-2 tw:gap-y-1 tw:font-ui tw:text-ink')
    // small: the popup and the side panel; large: the Manager, its items on the rule. Minimum
    // heights, so the bar grows when its items wrap in a narrow pane instead of spilling out.
    this.variants('size', {
      small: 'tw:min-h-14 tw:px-8 tw:py-2 tw:items-center tw:border-b tw:border-line',
      large: 'tw:min-h-20 tw:pb-3 tw:items-end tw:border-b-2 tw:border-edge'
    }, { default: 'small' })

    this.value('menuLabel', StimulusValueTypes.String, { default: '' })

    this.rendersOne('title', { required: true })
    // IconButton options without the look and the icon: the header adds them
    this.rendersOne('back', { component: IconButtonComponent })
    this.rendersMany('buttons', { component: ButtonComponent })
    // Menu options without the trigger: the header adds it
    this.rendersOne('menu', { component: MenuComponent })

    this.validates('menuMustHaveALabel')
  }

  /**
   * The More menu's ⋯ trigger has no words: `menuLabel` names it.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static menuMustHaveALabel ({ menuLabel, slots }) {
    return !slots.menu.hasContent || menuLabel !== ''
  }

  /**
   * Back, the title, then the buttons and the More menu at the end. The
   * buttons are placed by position: a button that keeps its place when the
   * view renders the header again keeps its element, and the focus on it.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { back, buttons, menu } = this.slots
    const end = this.htmlTag('div', { classes: 'tw:ml-auto tw:flex tw:items-center tw:gap-2' })
    return html`
      ${back.render({
        variant: 'invisible',
        size: 'small',
        classes: 'tw:-ml-2',
        slots: { icon: { values: { name: 'chevron-left' } } }
      })}
      ${SectionHeaderComponent.titleFor(this)}
      ${end.render(html`
        ${buttons.map(button => button.render({ size: 'small' }))}
        ${menu.render({
          values: { align: 'end' },
          slots: {
            iconButton: { variant: 'invisible', size: 'small', values: { label: this.menuLabel }, slots: { icon: { values: { name: 'more' } } } }
          }
        })}`)}`
  }

  /**
   * The title as the page's `<h1>`: a large Heading in the Manager; in the
   * popup and the side panel, 14px semibold in the header's interface
   * font, a size Heading doesn't have. It has the id `<id>-title` and
   * `tabindex="-1"`, so a view can move focus to it when what had focus is gone.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {import('lit-html').TemplateResult}
   */
  static titleFor (renderArguments) {
    const title = renderArguments.slots.title.render()
    const id = `${renderArguments.id}-title`
    const attributes = { tabindex: '-1' }
    if (renderArguments.size === 'large') {
      return HeadingComponent.render({ tag: 'h1', id, attributes, size: 'large', classes: TITLE_WRAP, slots: { default: title } })
    }
    // a flex h1, so the Text's line alone sets its height
    return renderArguments.htmlTag('h1', { id, attributes, classes: `tw:flex tw:m-0 ${TITLE_WRAP}` })
      .render(TextComponent.render({ font: 'ui', weight: 'semibold', classes: TITLE_WRAP, slots: { default: title } }))
  }
}
