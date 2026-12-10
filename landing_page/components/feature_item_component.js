import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { BUTTON_SIZES, ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'

/**
 * Switched off on the trigger, as on Disclosure's: Button's size, so the row sets its own height and spacing; its
 * single line and tight leading, so a long title wraps; its centring, so the words sit at the start; and its
 * interface font, so the title takes the heading's.
 */
const TRIGGER_SWITCHED_OFF = {
  [BUTTON_SIZES.medium]: false,
  'tw:whitespace-nowrap': false,
  'tw:leading-none': false,
  'tw:justify-center': false,
  'tw:font-ui': false
}

/**
 * One feature in the Features list: its number and title, a heading holding
 * a real `<button>` with `aria-expanded`, and, while it is the picked one,
 * the sentence that explains it, which the button points at with
 * `aria-controls`. Picked, it is raised: a surface with the ink edge and the
 * hard shadow.
 *
 * Pressing the button asks to pick it (`pick`); Features, which keeps one
 * feature picked at a time, listens and picks it. The trigger's id is
 * `${id}-trigger`, so Features can move the focus between the items.
 *
 * @example
 * Webpage.FeatureItem.render({
 *   id: 'features-feature-0',
 *   selected: true,
 *   values: { number: 1 },
 *   slots: { title: 'Download straight to your reMarkable', default: 'Send a document from any page…' },
 *   actions: { pick: this.boundMethodToChildComponent('select') }
 * })
 */
export class FeatureItemComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:border')
    this.variants('selected', {
      false: 'tw:border-line',
      true: 'tw:bg-surface tw:border-edge tw:shadow-hard'
    }, { default: false })
    // its place in the list, from 1, shown as 01, 02…
    this.value('number', StimulusValueTypes.Number, { default: 1 })
    this.rendersOne('title', { required: true })
    this.rendersOne('default', { required: true })
    this.actions({ pick: 'yo-webpage--feature-item:pick' })
  }

  /**
   * The heading with the trigger, then the sentence, hidden unless picked.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const bodyId = `${this.id}-body`
    const trigger = ButtonComponent.render({
      id: `${this.id}-trigger`,
      variant: 'invisible',
      block: true,
      classes: { ...TRIGGER_SWITCHED_OFF, 'tw:px-4.5 tw:py-4 tw:text-left': true },
      aria: { expanded: this.selected, controls: bodyId },
      slots: {
        // the number and the title on one baseline, the title wrapping beside the number; the space between them,
        // which the flex row doesn't draw, keeps them two words in the button's name
        default: html`<span class="tw:flex tw:items-baseline tw:gap-3">${TextComponent.render({
          tone: 'hint',
          tabular: true,
          classes: 'tw:shrink-0',
          slots: { default: String(this.number).padStart(2, '0') }
        })} <span>${this.slots.title.render()}</span></span>`
      },
      actions: { press: this.boundMethodToChildComponent('requestPick') }
    })
    const body = this.htmlTag('div', { id: bodyId, attributes: { hidden: !this.selected }, classes: 'tw:ps-13 tw:pe-4.5 tw:pb-4.5' })
    return html`
      ${HeadingComponent.render({ tag: 'h3', size: 'small', slots: { default: trigger } })}
      ${body.render(TextComponent.render({ tag: 'p', font: 'ui', size: 'large', tone: 'muted', slots: { default: this.slots.default.render() } }))}`
  }

  /** The trigger's press: asks Features to pick this feature. */
  requestPick () {
    this.dispatch('pick')
  }

  /** The pick action's own method, before the caller's: nothing to do, Features picks it. */
  pick () {}
}
