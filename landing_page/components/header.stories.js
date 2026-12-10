import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { HeaderComponent } from './header_component.js'

export default { title: 'Webpage/Header', parameters: { layout: 'fullscreen' } }

// A page has one header and one Main navigation; they repeat only because the story shows both appearances.
const BOTH_APPEARANCES = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-banner', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

/**
 * The site at 1280px, scrolling sideways on a narrower canvas rather than
 * squeezing it.
 *
 * @param {unknown} content
 * @param {'light' | 'dark'} [appearance] without one, the toolbar's Appearance
 * @returns {import('lit-html').TemplateResult}
 */
const screen = (content, appearance) => html`
  <div class="tw:w-[min(1282px,calc(100vw-3rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div data-appearance=${appearance ?? nothing} class="tw:w-[1280px] tw:bg-page tw:text-ink tw:font-ui">${content}</div>
  </div>`

export const Overview = {
  parameters: BOTH_APPEARANCES,
  render: () => showcase(section({
    title: 'Header',
    description: 'The header of every page: the name, which leads home, the sections and “Add to your browser”, which leads to the store band. In a window under 768px the sections and the install link move into the SiteMenu.'
  }, column(
    example('Light', screen(HeaderComponent.render(), 'light')),
    example('Dark', screen(HeaderComponent.render(), 'dark'))
  )))
}

export const Playground = playground(HeaderComponent, { frame: (header) => screen(header) })
