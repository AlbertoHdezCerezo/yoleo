import { html } from 'lit-html'
import { EyebrowComponent } from '../../../src/lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { SectionNavComponent } from '../../components/section_nav_component.js'
import { TagLinkComponent } from '../../components/tag_link_component.js'
import { CONTAINER } from '../../lib/container.js'
import { pathTo } from '../../lib/paths.js'

// The parts the Bitácora's pages share: the layout with its section sidebar, the page's title and its parts' headings.

/** Where a part's heading stops when a link leads to it: under the phones' "On this page" menu, and a little below the top on wide screens. */
const SCROLL_MARGIN = 'tw:scroll-mt-16 tw:md:scroll-mt-6'

/**
 * @param {object} options
 * @param {string} options.label the section navigation's name ("On this page")
 * @param {{ id: string, title: string }[]} options.sections the page's parts; none leaves the sidebar out
 * @param {unknown} options.content
 * @returns {import('lit-html').TemplateResult} the page's content beside its section sidebar (a menu at the top on phones)
 */
export const withSections = ({ label, sections, content }) => html`
  <div class="${CONTAINER} tw:pb-20 tw:md:flex tw:md:gap-16 tw:md:pt-14">
    ${sections.length > 0 ? SectionNavComponent.render({ id: 'sections', values: { label, sections } }) : ''}
    <div class="tw:min-w-0 tw:flex-1 tw:max-w-190 tw:pt-8 tw:md:pt-0">${content}</div>
  </div>`

/**
 * @param {object} options
 * @param {string} options.eyebrow the kicker above it (Bitácora, Tag, Post · 5 min read)
 * @param {string} options.title
 * @returns {import('lit-html').TemplateResult} the page's h1, its eyebrow inside so it reads in one piece
 */
export const pageTitle = ({ eyebrow, title }) => HeadingComponent.render({
  tag: 'h1',
  size: 'display',
  classes: { 'tw:md:text-5xl': true },
  slots: {
    default: html`${EyebrowComponent.render({ classes: { 'tw:block tw:mb-2': true, 'tw:text-hint': false, 'tw:text-ink-muted': true }, slots: { default: eyebrow } })}${title}`
  }
})

/**
 * @param {object} options
 * @param {string} options.id the part's id, which the section navigation leads to
 * @param {string} options.title
 * @returns {import('lit-html').TemplateResult} the h2 that opens a part of the page, over a rule in ink
 */
export const partHeading = ({ id, title }) => HeadingComponent.render({
  tag: 'h2',
  id,
  size: 'medium',
  classes: { 'tw:font-medium': false, [`tw:font-semibold tw:mt-12 tw:pb-3 tw:border-b tw:border-edge ${SCROLL_MARGIN}`]: true },
  slots: { default: title }
})

/** @returns {import('lit-html').TemplateResult} the link back to the Bitácora's index */
export const backToBitacora = () => LinkComponent.render({
  variant: 'action',
  classes: { 'tw:font-semibold': false, 'tw:text-sm': true },
  attributes: { href: pathTo('bitacora/') },
  slots: { default: 'The Bitácora', leadingVisual: { values: { name: 'arrow-left' } } }
})

/**
 * @param {{ id: string, count?: number }[]} tags the tags, by id; with a count, the posts that carry each
 * @param {'medium' | 'large'} [size]
 * @returns {import('lit-html').TemplateResult} a link to each tag's page
 */
export const tagList = (tags, size = 'medium') => html`
  <ul aria-label="Tags" class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-wrap tw:gap-1.5">
    ${tags.map(({ id, count }) => html`<li>${TagLinkComponent.render({ size, values: { tagId: id, ...(count === undefined ? {} : { count }) } })}</li>`)}
  </ul>`

/** @returns {import('lit-html').TemplateResult} the line that leads to the feed */
export const feedLine = () => TextComponent.render({
  tag: 'p',
  font: 'ui',
  tone: 'muted',
  classes: 'tw:mt-8',
  slots: { default: html`Follow along with the ${LinkComponent.render({ attributes: { href: pathTo('feed.xml') }, slots: { default: 'RSS feed' } })}: your reader fetches it, we never see who you are.` }
})
