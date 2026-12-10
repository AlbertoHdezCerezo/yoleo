import { html } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { example, section, showcase } from '../../.storybook/showcase.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { SectionNavComponent } from './section_nav_component.js'

export default { title: 'Webpage/SectionNav', parameters: { layout: 'fullscreen' } }

const SECTIONS = [
  { id: 'two-clicks', title: 'Two clicks, where you found it' },
  { id: 'nothing-stored', title: 'Nothing stored on a server' },
  { id: 'next', title: 'What comes next' }
]

/**
 * A text page's parts beside the navigation, in a box that scrolls, so the sidebar stays in view.
 *
 * @param {unknown} nav
 * @returns {import('lit-html').TemplateResult}
 */
const page = (nav) => html`
  <div class="tw:h-120 tw:overflow-y-auto tw:border tw:border-line tw:bg-page tw:px-4 tw:md:flex tw:md:gap-16 tw:md:px-6 tw:md:pt-6">
    ${nav}
    <div class="tw:flex tw:flex-col tw:gap-6 tw:pb-80">
      ${SECTIONS.map(({ id, title }) => html`
        <h2 id=${id} class="tw:m-0 tw:font-content tw:text-2xl tw:scroll-mt-16 tw:md:scroll-mt-6">${title}</h2>
        ${TextComponent.render({ tag: 'p', size: 'large', slots: { default: 'A part of the page, long enough to scroll past while the navigation stays in view.' } })}`)}
    </div>
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'SectionNav',
    description: 'A text page’s sections: a sidebar that stays in view on wide screens, an “On this page” menu at the top of the window on phones (narrow the canvas to see it). The part being read is marked with a filled square.'
  }, example('Beside a post', page(SectionNavComponent.render({ id: 'post-sections', values: { label: 'On this page', sections: SECTIONS } })))))
}

export const Playground = playground(SectionNavComponent, {
  args: { label: 'On this page', sections: SECTIONS },
  frame: (nav) => page(nav)
})
