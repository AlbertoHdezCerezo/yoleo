import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { IconButtonComponent } from '../../../lib/ui_framework/components/icon_button_component.js'

/**
 * The raised block under the side panel's section header: whatever the view
 * pins there (the current download, the chosen item's details, the
 * configuration editor, the New download preview), under an eyebrow and,
 * when the view allows it, a Close button. The list below it scrolls; the
 * pinned block stays.
 *
 * It is a `<section>` named by its eyebrow, so every pinned block is a
 * region screen reader users can find, with the name sighted users see.
 * The eyebrow's row is as high as the Close button, so nothing moves when
 * Close comes and goes; the content sits 16px under it.
 *
 * The caller gives Close its label, saying what it closes, and its press;
 * the section makes it an invisible small x button. When nothing is pinned,
 * the view leaves the section out, and after Close it moves focus back to the
 * row that opened the block.
 *
 * @example
 * // Downloads, a chosen download (Ds03)
 * SidePanelPinnedArea.render({
 *   slots: {
 *     eyebrow: 'Selected',
 *     close: { values: { label: 'Close details' }, actions: { press: this.boundMethodToChildComponent('closeDetails') } },
 *     default: downloadDetails
 *   }
 * })
 *
 * @example
 * // Downloads, the current download (Ds01): no Close
 * SidePanelPinnedArea.render({ slots: { eyebrow: 'Now', default: currentDownload } })
 */
export class SidePanelPinnedAreaComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes('tw:shrink-0 tw:flex tw:flex-col tw:gap-4 tw:bg-surface tw:border-b-2 tw:border-edge tw:px-8 tw:py-6 tw:text-ink')
    this.rendersOne('eyebrow', { component: EyebrowComponent, required: true })
    // The caller passes the label and the press; the section adds the look and the icon, which IconButton requires.
    this.rendersOne('close', { component: IconButtonComponent })
    this.rendersOne('default', { required: true })
    // The eyebrow's id is built from the element's id: the caller's or the generated one.
    this.aria({ labelledby: ({ id }) => `${id}-eyebrow` })
  }

  /**
   * The eyebrow's row, with Close at its end, then the pinned content.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    return html`
      <div class="tw:flex tw:min-h-7.5 tw:items-center tw:justify-between tw:gap-3">
        ${this.slots.eyebrow.render({ id: `${this.id}-eyebrow` })}
        ${this.slots.close.render({ variant: 'invisible', size: 'small', slots: { icon: { values: { name: 'x' } } } })}
      </div>
      <div>${this.slots.default.render()}</div>`
  }
}
