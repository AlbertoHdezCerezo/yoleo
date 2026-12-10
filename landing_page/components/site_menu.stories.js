import { playground } from '../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../.storybook/showcase.js'
import { SiteMenuComponent } from './site_menu_component.js'

export default { title: 'Webpage/SiteMenu', parameters: { layout: 'fullscreen' } }

const LINKS = [
  { attributes: { href: '#features' }, slots: { default: 'Features' } },
  { attributes: { href: '#about' }, slots: { default: 'About' } },
  { attributes: { href: '#bitacora' }, slots: { default: 'Bitácora' } },
  { attributes: { href: '#install' }, slots: { default: 'Add to your browser' } }
]

export const Overview = {
  render: () => showcase(
    section({
      title: 'SiteMenu',
      description: 'The site’s navigation on phones: the Menu button opens the links in a sheet across the top of the page, which closes with its close button, Escape, a click outside or once a link is followed.'
    }, appearances(() => example('Menu button; press it to open the sheet', SiteMenuComponent.render({ slots: { links: LINKS } })))))
}

export const Playground = playground(SiteMenuComponent, { args: { slots: { links: LINKS } } })
