import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { FooterComponent } from './footer_component.js'

export default { title: 'Webpage/Footer', parameters: { layout: 'fullscreen' } }

// A page has one footer and one Site and one Legal list; they repeat only because the story shows both appearances.
const BOTH_APPEARANCES = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-contentinfo', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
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
    title: 'Footer',
    description: 'The footer of every page: what YoLeo is and is not (CP-3), that the site keeps no data about its readers, and the site’s and the legal links.'
  }, column(
    example('Light', screen(FooterComponent.render(), 'light')),
    example('Dark', screen(FooterComponent.render(), 'dark'))
  )))
}

export const Playground = playground(FooterComponent, { frame: (footer) => screen(footer) })
