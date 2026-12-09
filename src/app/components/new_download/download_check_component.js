import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** Each tone's icon: the tone's colour is never the only cue, so its shape changes too. */
const ICONS = { attention: 'alert', danger: 'no-access' }

/**
 * One line of DownloadChecks: an `<li>` with an icon in its tone, a short
 * title saying what is wrong and one sentence saying what it means or what
 * to do. `attention` is something to know before sending (sent before);
 * `danger` blocks sending (the document couldn't be read). Only ever used
 * through DownloadChecks' `checks` slot. Every word comes from the caller.
 *
 * @example
 * // through DownloadChecks' checks slot (Fn13)
 * { tone: 'danger', slots: { title: 'Couldn’t read the document', default: 'The website answered “not found” (404). Check the link, or try again later.' } }
 */
export class DownloadCheckComponent extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    this.classes('tw:flex tw:gap-2.5 tw:px-3 tw:py-2.5')
    // The icon's colour is a rule about a child: on the Icon right inside the line.
    this.variants('tone', {
      attention: 'tw:*:data-[component=ui--icon]:text-attention',
      danger: 'tw:*:data-[component=ui--icon]:text-danger'
    }, { default: 'attention' })
    this.rendersOne('title', { required: true })
    this.rendersOne('default', { required: true })
  }

  /**
   * The tone's icon, 2px lower to sit on the title's first line, then the
   * title (13px semibold) over the sentence (12px muted). Text has neither
   * size, so the title swaps the medium size's font size and the sentence
   * keeps the content font's 18px line height in the interface font. A
   * long word (a folder path, a host name) breaks rather than overflowing.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      ${IconComponent.render({ values: { name: ICONS[this.tone] }, classes: { 'tw:mt-0.5': true } })}
      <span class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-0.5 tw:wrap-break-word">
        ${TextComponent.render({
          font: 'ui',
          size: 'mediumSmall',
          weight: 'semibold',
          slots: { default: this.slots.title.render() }
        })}
        ${TextComponent.render({
          font: 'ui',
          size: 'small',
          tone: 'muted',
          classes: { 'tw:data-[font=ui]:leading-4': false },
          slots: { default: this.slots.default.render() }
        })}
      </span>`
  }
}
