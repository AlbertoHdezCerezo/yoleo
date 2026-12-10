import { html, nothing } from 'lit-html'
import { example, section, showcase } from '../../../.storybook/showcase.js'
import { PageComponent } from '../../components/page_component.js'
import { postPage } from './post_page.js'

export default { title: 'Webpage/Bitácora/Post', parameters: { layout: 'fullscreen' } }

// A post as the build hands it to its page: its body is the HTML marked writes from the Markdown.
const POST = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'Printing papers to read them on a tablet felt backwards.',
  tags: ['story', 'remarkable-cloud'],
  html: `
    <p>The reMarkable is the best place I know to read a paper with a pen in hand. Getting the paper onto it was the
    worst part: download the PDF, find it, open the reMarkable app, drag it in, then pick a folder.</p>
    <h2>Two clicks, where you found it</h2>
    <p>YoLeo puts a small mark next to every link to a document. Click it and a card opens right there.</p>
    <ul><li>a folder per website;</li><li>size and format checks;</li><li>every download followed in the side panel.</li></ul>
    <blockquote><p>The best tool is the one that disappears while you read.</p></blockquote>`
}

/**
 * The site at 1280px, scrolling sideways on a narrower canvas rather than
 * squeezing it.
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
    title: 'A post’s page',
    description: 'bitacora/<slug>/: the post’s title, date, lede and tags, each tag leading to its page, then its body in a MarkdownContent. Plain until #396 designs it. Switch light and dark with the toolbar’s Appearance.'
  }, example('Why YoLeo exists', screen(PageComponent.render({ slots: { default: postPage({ post: POST }) } })))))
}
