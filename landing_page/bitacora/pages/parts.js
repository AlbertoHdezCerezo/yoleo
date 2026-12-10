import { html } from 'lit-html'
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { MarkdownContentComponent } from '../../components/markdown_content_component.js'
import { CONTAINER } from '../../lib/container.js'
import { pathTo } from '../../lib/paths.js'
import { TAGS } from '../tags.js'

/** How a date is written out: 1 December 2026. */
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// The plain parts the Bitácora's pages are made of until their design comes (#396).

/**
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult} the page's content, lined up to the site's bands
 */
export const bitacoraMain = (content) => html`<div class="${CONTAINER} tw:flex tw:flex-col tw:gap-10 tw:py-12">${content}</div>`

/**
 * @param {string} date YYYY-MM-DD
 * @returns {import('lit-html').TemplateResult} the date, written out (1 December 2026)
 */
export const dateline = (date) => html`
  <time datetime=${date}>${TextComponent.render({
    font: 'ui',
    tone: 'muted',
    slots: { default: DATE_FORMAT.format(new Date(`${date}T00:00:00Z`)) }
  })}</time>`

/**
 * @param {string[]} tags the ids of a post's tags
 * @returns {import('lit-html').TemplateResult} a link to each tag's page
 */
export const tagLinks = (tags) => html`
  <ul aria-label="Tags" class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-4 tw:p-0">
    ${tags.map((id) => html`<li>${LinkComponent.render({
      attributes: { href: pathTo(`bitacora/tags/${id}/`) },
      slots: { default: TAGS.find((tag) => tag.id === id).name }
    })}</li>`)}
  </ul>`

/**
 * @param {import('../build/post.js').PostData} post
 * @param {'h2' | 'h3'} headingTag the title's heading, one level under the page's part it is in
 * @returns {import('lit-html').TemplateResult} the post's title, leading to its page, its date, lede and tags
 */
export const postSummary = (post, headingTag) => html`
  <article class="tw:flex tw:flex-col tw:gap-2">
    ${HeadingComponent.render({ tag: headingTag, size: 'small', slots: { default: LinkComponent.render({ attributes: { href: pathTo(post.path) }, slots: { default: post.title } }) } })}
    ${dateline(post.date)}
    ${TextComponent.render({ tag: 'p', size: 'large', slots: { default: post.lede } })}
    ${tagLinks(post.tags)}
  </article>`

/**
 * @param {string} rendered HTML the build rendered from the Bitácora's own Markdown
 * @returns {import('lit-html').TemplateResult} it inside a MarkdownContent
 */
// unsafeHTML is safe here: the HTML comes from the Markdown files in this repository, rendered at build time, never from a reader or another host.
export const markdown = (rendered) => MarkdownContentComponent.render({ slots: { default: unsafeHTML(rendered) } })
