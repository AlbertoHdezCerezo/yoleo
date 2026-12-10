import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { IndependenceStripComponent } from './independence_strip_component.js'

export default { title: 'Webpage/IndependenceStrip', parameters: { layout: 'fullscreen' } }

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
  render: () => showcase(section({
    title: 'IndependenceStrip',
    description: 'The strip at the very top of every page that says YoLeo is an independent project, not made by, endorsed by or affiliated with reMarkable AS (CP-3).'
  }, column(
    example('Light', screen(IndependenceStripComponent.render(), 'light')),
    example('Dark', screen(IndependenceStripComponent.render(), 'dark'))
  )))
}

export const Playground = playground(IndependenceStripComponent, { frame: (strip) => screen(strip) })
