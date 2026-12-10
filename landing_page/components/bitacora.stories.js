import { html, nothing } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { example, section, showcase } from '../../.storybook/showcase.js'
import { BitacoraComponent } from './bitacora_component.js'

export default { title: 'Webpage/Bitacora', parameters: { layout: 'fullscreen' } }

// The newest posts and releases, as the build hands them to the landing page.
const RELEASES = [
  { version: '1.0.0', id: 'release-1.0.0', title: 'First public version', date: '2026-12-08', highlights: ['Two-click downloads from any page', 'A folder per website', 'Size and format checks'], html: '' },
  { version: '0.9.0', id: 'release-0.9.0', title: 'Beta', date: '2026-11-17', highlights: ['Side panel with every download', 'Retries and a log per download'], html: '' }
]

const POSTS = [
  {
    slug: 'how-a-document-gets-there',
    path: 'bitacora/how-a-document-gets-there/',
    title: 'How a document gets to your reMarkable',
    date: '2026-12-05',
    lede: 'From the link on the page to the cloud, step by step: the mark, the checks, the download and the folder.',
    tags: ['how-it-works', 'remarkable-cloud'],
    html: '',
    sections: [],
    readingMinutes: 8
  },
  {
    slug: 'why-yoleo-exists',
    path: 'bitacora/why-yoleo-exists/',
    title: 'Why YoLeo exists',
    date: '2026-12-01',
    lede: 'Printing papers to read them on a tablet felt backwards. How a small annoyance became a browser extension.',
    tags: ['story'],
    html: '',
    sections: [],
    readingMinutes: 5
  }
]

/**
 * The site at 1280px, scrolling sideways on a narrower canvas rather than squeezing it.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const screen = (content) => html`
  <div class="tw:w-[min(1282px,calc(100vw-3rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div data-appearance=${nothing} class="tw:w-[1280px] tw:bg-page tw:text-ink">${content}</div>
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'Bitacora',
    description: 'The landing page’s Bitácora section: what it is, a button that opens it, and the newest releases beside the newest posts, half and half (stacked on phones). Switch light and dark with the toolbar’s Appearance.'
  }, example('Two releases and two posts', screen(BitacoraComponent.render({ id: 'bitacora', values: { posts: POSTS, releases: RELEASES } })))))
}

export const Playground = playground(BitacoraComponent, { args: { posts: POSTS, releases: RELEASES }, frame: (bitacora) => screen(bitacora) })
