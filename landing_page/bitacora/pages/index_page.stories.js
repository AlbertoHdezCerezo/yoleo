import { html, nothing } from 'lit-html'
import { example, section, showcase } from '../../../.storybook/showcase.js'
import { PageComponent } from '../../components/page_component.js'
import { indexPage } from './index_page.js'

export default { title: 'Webpage/Bitácora/Index', parameters: { layout: 'fullscreen' } }

// Posts and releases as the build hands them to the page: the bodies already HTML.
const POSTS = [
  {
    slug: 'how-the-mark-finds-documents',
    path: 'bitacora/how-the-mark-finds-documents/',
    title: 'How the mark finds documents',
    date: '2026-12-08',
    lede: 'Which links get a mark, and why some PDFs don’t.',
    tags: ['how-it-works'],
    html: '<p>YoLeo looks at every link on the page.</p>'
  },
  {
    slug: 'why-yoleo-exists',
    path: 'bitacora/why-yoleo-exists/',
    title: 'Why YoLeo exists',
    date: '2026-12-01',
    lede: 'Printing papers to read them on a tablet felt backwards.',
    tags: ['story', 'remarkable-cloud'],
    html: '<p>The reMarkable is the best place I know to read a paper with a pen in hand.</p>'
  }
]

const RELEASES = [
  {
    version: '1.0.0',
    id: 'release-1.0.0',
    title: 'First public version',
    date: '2026-12-10',
    highlights: ['Download PDFs and EPUBs from any page.', 'A folder per website.'],
    html: '<p>Thanks to everyone who tried the beta.</p>'
  },
  {
    version: '0.9.0',
    id: 'release-0.9.0',
    title: 'Beta',
    date: '2026-11-15',
    highlights: ['The mark next to document links.', 'Downloads followed in the side panel.'],
    html: ''
  }
]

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
    title: 'The Bitácora’s index',
    description: 'bitacora/: the posts, each leading to its page, then the releases, each in a part of its own (bitacora/#release-1.0.0), newest first. Plain until #396 designs it. Switch light and dark with the toolbar’s Appearance.'
  }, example('Two posts and two releases', screen(PageComponent.render({ slots: { default: indexPage({ posts: POSTS, releases: RELEASES }) } })))))
}
