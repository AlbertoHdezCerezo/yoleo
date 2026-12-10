import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { example, section, showcase } from '../../.storybook/showcase.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { PageComponent } from './page_component.js'

export default { title: 'Webpage/Page', parameters: { layout: 'fullscreen' } }

// Plain words stand in for a page's sections, which their tickets fill.
const CONTENT = html`<div class="tw:max-w-6xl tw:mx-auto tw:px-6 tw:py-16">
  ${TextComponent.render({ tag: 'p', size: 'large', slots: { default: 'The page’s own content goes here.' } })}
</div>`

/**
 * The site at 1280px, scrolling sideways on a narrower canvas rather than
 * squeezing it. One page per story: the store band's id, `install`, is the
 * same on every page.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const screen = (content) => html`
  <div class="tw:w-[min(1282px,calc(100vw-3rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div data-appearance=${nothing} class="tw:w-[1280px]">${content}</div>
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'Page',
    description: 'The frame of every page: the independence strip, the header, the page’s content in its main landmark, the store band and the footer. It fills at least the window’s height. Switch light and dark with the toolbar’s Appearance.'
  }, example('A page with its content', screen(PageComponent.render({ slots: { default: CONTENT } })))))
}

export const Playground = playground(PageComponent, { args: { slots: { default: 'The page’s own content goes here.' } }, frame: (page) => screen(page) })
