import { html, nothing } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { AboutComponent } from './about_component.js'

export default { title: 'Webpage/About', parameters: { layout: 'fullscreen' } }

// A page has one About; its region's name repeats only because the story shows it on both appearances.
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
    title: 'About',
    description: 'The landing page’s About: the questions a visitor asks, one open at a time, then the story with links ' +
      'to its post and to the source code. Each block splits the width half and half, heading left, content right.'
  }, column(
    example('Light page', screen(AboutComponent.render({ id: 'about-light' }), 'light')),
    example('Dark page', screen(AboutComponent.render({ id: 'about-dark' }), 'dark'))
  )))
}

export const Playground = playground(AboutComponent, { frame: (about) => screen(about) })

export const Phone = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  render: () => showcase(section({
    title: 'Phone',
    description: 'Below 768px each block stacks its heading above its content, and the headings step down to 30px.'
  }, example('At the phone’s width', html`<div class="tw:bg-page tw:text-ink tw:font-ui">${AboutComponent.render({ id: 'about-phone' })}</div>`)))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab moves from one question to the next, then to the links of the open answer and the story; Enter or ' +
      'Space opens or closes the focused question, and the first one opens with the page.'
  }, example('Tab, then Enter or Space', screen(AboutComponent.render({ id: 'about-keyboard' }))))),
  play: async ({ canvasElement }) => {
    const [first, second] = canvasElement.querySelectorAll('h3 button')
    await expect(first).toHaveAttribute('aria-expanded', 'true')

    await userEvent.tab()
    await expect(first).toHaveFocus()
    await userEvent.tab()
    await expect(second).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(second).toHaveAttribute('aria-expanded', 'true'))
    await expect(first).toHaveAttribute('aria-expanded', 'false')
  }
}
