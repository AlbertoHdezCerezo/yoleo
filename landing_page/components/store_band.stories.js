import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { StoreBandComponent } from './store_band_component.js'

export default { title: 'Webpage/StoreBand', parameters: { layout: 'fullscreen' } }

// A page has one store band; its heading repeats only because the story shows the band on both appearances.
const BOTH_APPEARANCES = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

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
    title: 'StoreBand',
    description: 'The band near the foot of every page with a link to each store, the first one filled. It is dark in either appearance, and its content is drawn in the dark appearance.'
  }, column(
    example('Light page', screen(StoreBandComponent.render(), 'light')),
    example('Dark page', screen(StoreBandComponent.render(), 'dark'))
  )))
}

export const Playground = playground(StoreBandComponent, { frame: (band) => screen(band) })
