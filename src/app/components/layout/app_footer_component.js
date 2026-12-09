import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

// The product's name, the only words the footer writes itself.
const WORDMARK = 'YoLeo'

/**
 * The 36px ink strip at the bottom of the popup, the side panel and the
 * Manager: the YoLeo wordmark, the version, and the disclaimer at the far
 * end. A `<footer>`, so inside a frame it is the page's last landmark
 * (`contentinfo`).
 *
 * The view reads the version from the manifest and passes it, and the
 * disclaimer comes translated from the caller; the component never reads
 * either itself.
 *
 * @example
 * AppFooter.render({
 *   surface: 'manager',
 *   values: { version: browser.runtime.getManifest().version },
 *   slots: { default: 'Not an official reMarkable product' }
 * })
 */
export class AppFooterComponent extends BaseComponent {
  static {
    this.defaultTag('footer', { allowed: ['footer'] })
    this.classes('tw:h-9 tw:flex tw:items-center tw:gap-2 tw:bg-ink tw:text-on-ink tw:font-ui tw:text-[11px]')
    // Only the side padding follows the surface, as drawn on Dp01, Ds01 and Dm01.
    this.variants('surface', { popup: 'tw:px-3', sidePanel: 'tw:px-3', manager: 'tw:px-4' }, { default: 'popup' })
    this.value('version', StimulusValueTypes.String)
    this.rendersOne('default', { required: true })
  }

  static template () {
    return html`
      ${TextComponent.render({ size: 'small', weight: 'semibold', classes: { 'tw:text-ink': false }, slots: { default: WORDMARK } })}
      <span>${this.version}</span>
      <span class="tw:ml-auto tw:text-right">${this.slots.default.render()}</span>`
  }
}
