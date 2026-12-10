import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { DisclosureComponent } from './disclosure_component.js'

/** The Disclosure's identifier, for the menu it closes once a link is followed. */
const DISCLOSURE = 'yo-webpage--disclosure'

/**
 * Where a part counts as the one being read: a band from 10% to 40% of the
 * window's height, so the part whose heading crossed into it last is current.
 */
const READING_BAND = '-10% 0px -60% 0px'

/**
 * A text page's sections, to move through it: on wide screens a sidebar that
 * stays in view while the page scrolls, under an eyebrow with its name; on
 * phones a menu that stays at the top of the window ("On this page", a
 * Disclosure) and closes once one of its links is followed. Each link leads
 * to a part of the page by its id. The part being read is marked in both,
 * with `aria-current="location"`, a filled square and the ink colour.
 *
 * The page puts it beside its content: the sidebar's column is the
 * component's own width, 220px, and it takes none on phones.
 *
 * @example
 * Webpage.SectionNav.render({
 *   values: {
 *     label: 'On this page',
 *     sections: [{ id: 'two-clicks', title: 'Two clicks, where you found it' }]
 *   }
 * })
 */
export class SectionNavComponent extends BaseComponent {
  #observer

  static {
    this.defaultTag('div', { allowed: ['div'] })
    // sticky on both: the sidebar beside the content, the phones' menu at the top of the window
    this.classes('tw:sticky tw:top-0 tw:z-10 tw:md:top-6 tw:md:self-start tw:md:w-55 tw:md:shrink-0')
    // its name: the sidebar's eyebrow, the menu's summary and both navigations' label
    this.value('label', StimulusValueTypes.String)
    // the page's parts, each `{ id, title }`
    this.value('sections', StimulusValueTypes.Array, { default: [] })

    this.validates('sectionsMustBeGiven')
  }

  /**
   * A navigation with nothing to lead to is no navigation.
   * @param {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static sectionsMustBeGiven ({ sections }) {
    return sections.length > 0
  }

  static template () {
    const links = (where) => html`
      <ul class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-col">
        ${this.sections.map(({ id, title }) => html`<li>${LinkComponent.render({
          id: `${this.id}-${where}-${id}`,
          variant: 'muted',
          // a row of the menu: no underline; the part being read is in ink, its square filled
          classes: {
            'tw:underline': false,
            'tw:group tw:flex tw:items-center tw:gap-2.5 tw:py-1.5 tw:font-ui tw:text-sm tw:no-underline': true,
            'tw:aria-[current=location]:text-ink tw:aria-[current=location]:font-semibold': true
          },
          attributes: { href: `#${id}` },
          slots: { default: html`<span aria-hidden="true" class="tw:size-1.5 tw:shrink-0 tw:border tw:border-deco tw:group-aria-[current=location]:border-ink tw:group-aria-[current=location]:bg-ink"></span>${title}` },
          actions: { follow: this.boundMethodToChildComponent('closeMenu') }
        })}</li>`)}
      </ul>`
    const sidebar = this.htmlTag('nav', { aria: { label: this.label }, classes: 'tw:hidden tw:md:flex tw:flex-col' })
    const menu = this.htmlTag('div', { classes: 'tw:md:hidden tw:-mx-4 tw:px-4 tw:bg-page tw:border-b tw:border-line' })
    return html`
      ${sidebar.render(html`
        ${EyebrowComponent.render({
          classes: { 'tw:text-hint': false, 'tw:text-ink-muted tw:pb-2 tw:mb-1 tw:border-b tw:border-line': true },
          slots: { default: this.label }
        })}
        ${links('sidebar')}`)}
      ${menu.render(DisclosureComponent.render({
        id: `${this.id}-menu`,
        size: 'medium',
        values: { level: 2, icon: 'text' },
        slots: { summary: this.label, default: this.htmlTag('nav', { aria: { label: this.label } }).render(links('menu')) }
      }))}`
  }

  /** Marks the part being read as it scrolls by. */
  connect () {
    const parts = this.sectionsValue.map(({ id }) => document.getElementById(id)).filter(Boolean)
    this.#observer = new window.IntersectionObserver((entries) => {
      const reached = entries.filter(({ isIntersecting }) => isIntersecting).at(-1)
      if (reached) this.#markCurrent(reached.target.id)
    }, { rootMargin: READING_BAND })
    parts.forEach((part) => this.#observer.observe(part))
    if (parts.length > 0) this.#markCurrent(parts[0].id)
  }

  disconnect () {
    this.#observer?.disconnect()
  }

  /** A link's follow: marks its part, and closes the phones' menu, which would cover it. */
  closeMenu (event) {
    this.#markCurrent(event.currentTarget.hash.slice(1))
    const menu = this.element.querySelector(`[data-controller~="${DISCLOSURE}"]`)
    const disclosure = menu && this.application.getControllerForElementAndIdentifier(menu, DISCLOSURE)
    if (disclosure) disclosure.openValue = false
  }

  /** @param {string} id the part being read */
  #markCurrent (id) {
    this.element.querySelectorAll('a[href^="#"]').forEach((link) => {
      if (link.hash === `#${id}`) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
  }
}
