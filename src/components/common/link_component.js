import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { TooltipComponent } from './tooltip_component.js'

/**
 * The tooltip with a link's address. It belongs to the link, its closest focusable ancestor, which points
 * aria-describedby at its bubble. A long address wraps anywhere instead of overflowing the bubble.
 *
 * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
 * @returns {import('lit-html').TemplateResult}
 */
const addressTooltip = ({ id, attributes }) => TooltipComponent.render({
  id: `${id}-url`,
  classes: 'tw:wrap-anywhere',
  values: { delay: 'medium' },
  slots: { default: attributes.href }
})

/**
 * A link: a real `<a href>` that goes somewhere (another view, a website, the
 * support email). A button does something; a link goes somewhere. In content
 * it takes the font around it and is always underlined, so it never depends
 * on colour; an action link stands on its own in the interface font, with an
 * optional icon on either side. An external link opens in a new tab and says
 * so to screen readers, in the caller's words. When the text doesn't show
 * where the link goes, `urlTooltip` shows its address in a tooltip on hover
 * and keyboard focus.
 *
 * @example
 * html`48 MB; the limit is 20 MB. ${Link.render({
 *   attributes: { href: configurationsUrl },
 *   slots: { default: 'Change it in Configurations' },
 *   actions: { follow: this.boundMethodToChildComponent('openConfigurations') }
 * })}`
 *
 * @example
 * Link.render({
 *   attributes: { href: 'https://my.remarkable.com' },
 *   values: { external: true, externalHint: '(opens in a new tab)' },
 *   slots: { default: 'my.remarkable.com' }
 * })
 * Link.render({ attributes: { href: download.url }, values: { urlTooltip: true }, slots: { default: 'the original link' } })
 * Link.render({ variant: 'action', attributes: { href: managerUrl }, slots: { default: 'Open Manager', trailingVisual: { values: { name: 'arrow-right' } } } })
 */
export class LinkComponent extends BaseComponent {
  static {
    this.defaultTag('a', { allowed: ['a'] })
    this.classes('tw:cursor-pointer tw:decoration-1 tw:underline-offset-3 tw:hover:decoration-2 ' +
      'tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-ink')
    // Default, muted and danger sit in content, so they are underlined at rest (WCAG 1.4.1);
    // action stands alone and underlines on hover only.
    this.variants('variant', {
      default: 'tw:text-ink tw:underline',
      muted: 'tw:text-ink-muted tw:underline tw:decoration-line tw:hover:text-ink tw:hover:decoration-current',
      action: 'tw:inline-flex tw:items-center tw:gap-1 tw:text-ink tw:font-ui tw:font-semibold tw:no-underline tw:hover:underline',
      danger: 'tw:text-danger tw:underline'
    }, { default: 'default' })
    this.value('external', StimulusValueTypes.Boolean, { default: false })
    this.value('externalHint', StimulusValueTypes.String, { default: '' })
    this.value('urlTooltip', StimulusValueTypes.Boolean, { default: false })
    this.attribute({
      target: ({ external }) => (external ? '_blank' : null),
      rel: ({ external }) => (external ? 'noopener noreferrer' : null)
    })
    this.aria({ describedby: ({ id, urlTooltip }) => (urlTooltip ? `${id}-url-bubble` : null) })
    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: IconComponent })
    this.rendersOne('trailingVisual', { component: IconComponent })
    this.actions({ follow: 'click' })

    this.validates('linkMustHaveAnHref', 'externalLinkMustHaveAHint', 'onlyActionLinksCanHaveVisuals')
  }

  /**
   * A link without somewhere to go is a button.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static linkMustHaveAnHref ({ attributes }) {
    return Boolean(attributes?.href)
  }

  /**
   * A new tab is never a surprise: screen readers hear the caller's hint.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static externalLinkMustHaveAHint ({ external, externalHint }) {
    return !external || Boolean(externalHint)
  }

  /**
   * An icon breaks a sentence, so only action links, which stand alone, have them.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static onlyActionLinksCanHaveVisuals ({ variant, slots }) {
    return variant === 'action' || !(slots.leadingVisual.hasContent || slots.trailingVisual.hasContent)
  }

  static template () {
    // The hint starts with a space, so screen readers don't read it as one word with the text; inside the
    // hidden span, the space isn't underlined after the visible text.
    return html`${this.slots.leadingVisual.render()}${this.slots.default.render()}${this.slots.trailingVisual.render()}${this.external
      ? html`<span class="tw:sr-only"> ${this.externalHint}</span>`
      : nothing}${this.urlTooltip ? addressTooltip(this) : nothing}`
  }

  /** The follow action's own method, before the caller's: the link adds nothing, the browser follows it. */
  follow () {}
}
