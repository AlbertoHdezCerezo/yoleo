import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { IconButtonComponent } from '../../src/lib/ui_framework/components/icon_button_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'

/**
 * The site's navigation on phones, where the header has no room for it: a
 * Menu button that opens the links in a sheet across the top of the page.
 * The sheet is a popover, so Escape and a click outside it close it, as does
 * its close button; following one of its links closes it too, since most of
 * them lead to a part of the same page.
 *
 * @example
 * Webpage.SiteMenu.render({
 *   classes: { 'tw:md:hidden': true },
 *   slots: { links: [{ attributes: { href: '#features' }, slots: { default: 'Features' } }] }
 * })
 */
export class SiteMenuComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.rendersMany('links', { component: LinkComponent, required: true })
    this.target('sheet')
  }

  static template () {
    const sheetId = `${this.id}-sheet`
    const sheet = this.htmlTag('nav', {
      id: sheetId,
      attributes: { popover: 'auto' },
      aria: { label: 'Menu' },
      // The browser hides a closed popover with display: none; `open:` (:popover-open) keeps it so.
      classes: 'tw:open:flex tw:flex-col tw:gap-4 tw:m-0 tw:inset-x-0 tw:top-0 tw:bottom-auto tw:w-full tw:p-4 ' +
        'tw:bg-page tw:text-ink tw:border-0 tw:border-b tw:border-edge tw:shadow-hard',
      stimulus: [this.stimulus.target('sheet')]
    })
    return html`
      ${IconButtonComponent.render({
        size: 'large',
        values: { label: 'Menu' },
        attributes: { popovertarget: sheetId },
        slots: { icon: { values: { name: 'menu' } } }
      })}
      ${sheet.render(html`
        ${IconButtonComponent.render({
          variant: 'invisible',
          classes: { 'tw:self-end': true },
          values: { label: 'Close the menu' },
          attributes: { popovertarget: sheetId, popovertargetaction: 'hide' },
          slots: { icon: { values: { name: 'x' } } }
        })}
        ${this.slots.links.map((link) => link.render({
          variant: 'action',
          classes: { 'tw:text-lg': true },
          actions: { follow: this.boundMethodToChildComponent('close') }
        }))}`)}`
  }

  /** Closes the sheet once one of its links is followed: the browser follows it after. */
  close () {
    this.sheetTarget.hidePopover()
  }
}
