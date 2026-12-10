import { html } from 'lit-html'
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js'
import { LinkComponent } from '../../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { MarkdownContentComponent } from '../../components/markdown_content_component.js'
import { formatDate } from '../../lib/dates.js'
import { pathTo } from '../../lib/paths.js'
import { startPage } from '../../lib/start_page.js'
import { backToBitacora, pageTitle, tagList, withSections } from './parts.js'

/**
 * @param {string} label Newer or Older
 * @param {import('../build/post.js').PostData} post
 * @param {boolean} [end] whether it sits at the row's end, its words lined up to the right
 * @returns {import('lit-html').TemplateResult} a link to the post, its title under the label
 */
const neighbour = (label, post, end = false) => LinkComponent.render({
  classes: { 'tw:underline': false, 'tw:flex tw:flex-col tw:gap-1 tw:flex-[1_1_240px] tw:no-underline tw:hover:underline': true, 'tw:text-right': end },
  attributes: { href: pathTo(post.path) },
  slots: {
    default: html`
      ${TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'hint', slots: { default: label } })}
      ${TextComponent.render({ size: 'large', weight: 'semibold', classes: { 'tw:text-base': false, 'tw:text-lg': true }, slots: { default: post.title } })}`
  }
})

/**
 * A Bitácora post's page, `bitacora/<slug>/`: a link back to the Bitácora,
 * the post's title, lede, date and tags, its body with an "On this page"
 * sidebar of its `##` parts, the tags again, and links to the posts before
 * and after it.
 *
 * @param {object} options
 * @param {import('../build/post.js').PostData} options.post
 * @param {import('../build/post.js').PostData | null} options.newer the post after it, if any
 * @param {import('../build/post.js').PostData | null} options.older the post before it, if any
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const postPage = ({ post, newer, older }) => withSections({
  label: 'On this page',
  sections: post.sections,
  content: html`
    ${backToBitacora()}
    <article class="tw:mt-6">
      <header class="tw:flex tw:flex-col tw:gap-3 tw:pb-6 tw:border-b tw:border-line">
        ${pageTitle({ eyebrow: `Post · ${post.readingMinutes} min read`, title: post.title })}
        ${TextComponent.render({
          tag: 'p',
          size: 'large',
          tone: 'muted',
          classes: { 'tw:text-base tw:leading-[26px]': false, 'tw:italic tw:text-xl tw:leading-8': true },
          slots: { default: post.lede }
        })}
        ${TextComponent.render({ tag: 'p', font: 'ui', tone: 'hint', slots: { default: html`<time datetime=${post.date}>${formatDate(post.date)}</time>` } })}
        ${tagList(post.tags.map((id) => ({ id })))}
      </header>
      ${MarkdownContentComponent.render({
        classes: 'tw:mt-8',
        // unsafeHTML is safe here: the body comes from the Markdown in this repository, rendered at build time.
        slots: { default: unsafeHTML(post.html) }
      })}
      <footer class="tw:mt-10 tw:pt-4 tw:border-t tw:border-line tw:flex tw:flex-wrap tw:items-center tw:gap-3">
        ${TextComponent.render({ font: 'ui', tone: 'muted', slots: { default: 'Filed under' } })}
        ${tagList(post.tags.map((id) => ({ id })))}
      </footer>
    </article>
    ${newer || older
      ? html`<nav aria-label="More posts" class="tw:mt-10 tw:pt-6 tw:border-t tw:border-edge tw:flex tw:flex-wrap tw:gap-4 tw:justify-between">
          ${newer ? neighbour('Newer', newer) : ''}
          ${older ? neighbour('Older', older, true) : ''}
        </nav>`
      : ''}`
})

/**
 * Starts a post's page. Called by the page's entry script, which the
 * `bitacora` Vite plugin writes with the post and its neighbours.
 *
 * @param {Parameters<typeof postPage>[0]} data
 */
export const startPostPage = (data) => startPage(() => postPage(data))
