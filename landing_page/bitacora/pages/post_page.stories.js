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
    <h2 id="two-clicks-where-you-found-it">Two clicks, where you found it</h2>
    <p>YoLeo puts a small mark next to every link to a document. Click it and a card opens right there.</p>
    <ul><li>a folder per website;</li><li>size and format checks;</li><li>every download followed in the side panel.</li></ul>
    <h2 id="nothing-stored-on-a-server">Nothing stored on a server</h2>
    <p>There is no YoLeo server. YoLeo talks to the reMarkable cloud from your browser.</p>
    <blockquote><p>The best tool is the one that disappears while you read.</p></blockquote>`,
  sections: [
    { id: 'two-clicks-where-you-found-it', title: 'Two clicks, where you found it' },
    { id: 'nothing-stored-on-a-server', title: 'Nothing stored on a server' }
  ],
  readingMinutes: 5
}

// The posts before and after it, for the links at its end.
const OLDER = { slug: 'hello', path: 'bitacora/hello/', title: 'Hello, Bitácora', date: '2026-11-20', lede: 'Why YoLeo keeps a log book.', tags: ['story'], html: '', sections: [], readingMinutes: 2 }
const NEWER = { slug: 'how-a-document-gets-there', path: 'bitacora/how-a-document-gets-there/', title: 'How a document gets to your reMarkable', date: '2026-12-05', lede: 'Step by step.', tags: ['how-it-works'], html: '', sections: [], readingMinutes: 8 }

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
    description: 'bitacora/<slug>/: a link back to the Bitácora, the post’s title, lede, date and tags, its body with an “On this page” sidebar of its parts, the tags again and the posts before and after it. Switch light and dark with the toolbar’s Appearance.'
  }, example('Why YoLeo exists', screen(PageComponent.render({ slots: { default: postPage({ post: POST, newer: NEWER, older: OLDER }) } })))))
}
