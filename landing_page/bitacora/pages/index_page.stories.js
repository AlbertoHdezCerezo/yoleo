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
    html: '<p>YoLeo looks at every link on the page.</p>',
    sections: [],
    readingMinutes: 8
  },
  {
    slug: 'why-yoleo-exists',
    path: 'bitacora/why-yoleo-exists/',
    title: 'Why YoLeo exists',
    date: '2026-12-01',
    lede: 'Printing papers to read them on a tablet felt backwards.',
    tags: ['story', 'remarkable-cloud'],
    html: '<p>The reMarkable is the best place I know to read a paper with a pen in hand.</p>',
    sections: [],
    readingMinutes: 5
  }
]

// Every tag the posts carry, with how many do.
const TAGS = [
  { id: 'story', name: 'Story', count: 1 },
  { id: 'how-it-works', name: 'How it works', count: 1 },
  { id: 'remarkable-cloud', name: 'reMarkable cloud', count: 1 }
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
    description: 'bitacora/: what the Bitácora is, then its releases (each with its notes), its posts and its tags with their counts, newest first; a section sidebar leads to each part (a menu at the top on phones). Switch light and dark with the toolbar’s Appearance.'
  }, example('Two releases, two posts and their tags', screen(PageComponent.render({ slots: { default: indexPage({ posts: POSTS, releases: RELEASES, tags: TAGS }) } })))))
}
