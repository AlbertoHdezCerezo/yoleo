import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { CONTAINER } from '../lib/container.js'
import { pathTo } from '../lib/paths.js'
import { INSTALL_ID } from '../lib/stores.js'
import { SiteMenuComponent } from './site_menu_component.js'

/** The site's sections, in the order the header and its phone menu show them. */
const SECTIONS = [
  { label: 'Features', path: '#features' },
  { label: 'About', path: '#about' },
  { label: 'Bitácora', path: 'bitacora/' }
]

const INSTALL = { label: 'Add to your browser', href: `#${INSTALL_ID}` }

const sectionLink = ({ label, path }) => ({ attributes: { href: pathTo(path) }, slots: { default: label } })

/**
 * The header of every page: the name, which leads home, the site's sections
 * and the way to install YoLeo, which leads to the store band. On phones the
 * sections and the install link move into the SiteMenu's sheet.
 *
 * @example
 * Webpage.Header.render()
 */
export class HeaderComponent extends BaseComponent {
  static {
    this.defaultTag('header', { allowed: ['header'] })
    this.classes('tw:bg-page tw:border-b tw:border-line')
  }

  static template () {
    return html`
      <div class="${CONTAINER} tw:flex tw:items-center tw:gap-6 tw:py-3.5">
        ${LinkComponent.render({
          variant: 'action',
          classes: { 'tw:font-ui': false, 'tw:font-semibold': false, 'tw:font-content tw:font-bold tw:text-2xl': true },
          attributes: { href: pathTo('') },
          slots: { default: 'YoLeo' }
        })}
        <nav aria-label="Main" class="tw:flex tw:flex-1 tw:gap-5 tw:text-sm tw:max-md:hidden">
          ${SECTIONS.map((section) => LinkComponent.render({ variant: 'action', classes: { 'tw:font-semibold': false }, ...sectionLink(section) }))}
        </nav>
        ${ButtonComponent.render({
          tag: 'a',
          variant: 'primary',
          classes: { 'tw:max-md:hidden': true },
          attributes: { href: INSTALL.href },
          slots: { default: INSTALL.label, leadingVisual: { values: { name: 'download' } } }
        })}
        ${SiteMenuComponent.render({
          classes: { 'tw:ml-auto tw:md:hidden': true },
          slots: { links: [...SECTIONS.map(sectionLink), { attributes: { href: INSTALL.href }, slots: { default: INSTALL.label } }] }
        })}
      </div>`
  }
}
