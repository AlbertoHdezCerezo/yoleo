import { html, nothing } from 'lit-html'
import { example, section, showcase } from '../../../.storybook/showcase.js'
import { PageComponent } from '../../components/page_component.js'
import { tagPage } from './tag_page.js'

export default { title: 'Webpage/Bitácora/Tag', parameters: { layout: 'fullscreen' } }

// A tag and the posts that carry it, as the build hands them to the tag's page.
const TAG = { id: 'story', name: 'Story' }

const POSTS = [
  {
    slug: 'a-year-of-yoleo',
    path: 'bitacora/a-year-of-yoleo/',
    title: 'A year of YoLeo',
    date: '2027-12-01',
    lede: 'What a year of downloads taught me about reading on a tablet.',
    tags: ['story'],
    html: '<p>A year ago YoLeo was a weekend project.</p>',
    sections: [],
    readingMinutes: 6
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

// Every tag in use, with how many posts carry it.
const TAGS = [
  { id: 'story', name: 'Story', count: 2 },
  { id: 'remarkable-cloud', name: 'reMarkable cloud', count: 1 }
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
    title: 'A tag’s page',
    description: 'bitacora/tags/<id>/: a link back to the Bitácora, the posts that carry the tag, newest first, then every tag in use; a section sidebar leads to each part. Switch light and dark with the toolbar’s Appearance.'
  }, example('Posts tagged Story', screen(PageComponent.render({ slots: { default: tagPage({ tag: TAG, posts: POSTS, tags: TAGS }) } })))))
}
