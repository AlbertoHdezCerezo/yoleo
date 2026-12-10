import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { pathTo } from '../lib/paths.js'
import { INSTALL_ID } from '../lib/stores.js'

/** The footer's lists of links, each under its title. */
const LISTS = [
  {
    title: 'Site',
    links: [
      { label: 'Features', path: '#features' },
      { label: 'The Bitácora', path: 'bitacora/' },
      { label: 'Get YoLeo', path: `#${INSTALL_ID}` }
    ]
  },
  {
    title: 'Legal',
    links: [
      { label: 'Impressum', path: 'legal/impressum/' },
      { label: 'Privacy', path: 'legal/privacy/' },
      { label: 'Licence', path: 'legal/licence/' }
    ]
  }
]

const paragraph = (words) => TextComponent.render({ tag: 'p', font: 'ui', tone: 'muted', slots: { default: words } })

const list = ({ title, links }) => html`
  <nav aria-label="${title}" class="tw:flex tw:flex-col tw:gap-2">
    ${EyebrowComponent.render({ slots: { default: title } })}
    ${links.map(({ label, path }) => LinkComponent.render({ classes: { 'tw:text-sm': true }, attributes: { href: pathTo(path) }, slots: { default: label } }))}
  </nav>`

/**
 * The footer of every page: what YoLeo is and is not (CP-3), that the site
 * keeps no data about its readers, and the links to the site's pages and its
 * legal ones.
 *
 * @example
 * Webpage.Footer.render()
 */
export class FooterComponent extends BaseComponent {
  static {
    this.defaultTag('footer', { allowed: ['footer'] })
    this.classes('tw:border-t tw:border-line')
  }

  static template () {
    return html`
      <div class="${CONTAINER} tw:flex tw:flex-wrap tw:gap-x-10 tw:gap-y-6 tw:pt-8 tw:pb-10">
        <div class="tw:flex tw:flex-col tw:gap-2 tw:grow tw:basis-80">
          ${TextComponent.render({ tag: 'p', size: 'large', weight: 'semibold', slots: { default: 'YoLeo' } })}
          ${paragraph('An independent project. Not an official reMarkable product and not affiliated with reMarkable AS; it works with reMarkable.')}
          ${paragraph('No cookies, no analytics, no tracking. We keep no data about you on any server.')}
        </div>
        ${LISTS.map(list)}
      </div>`
  }
}
