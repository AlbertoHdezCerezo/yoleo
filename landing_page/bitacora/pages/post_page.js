import { html } from 'lit-html'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { startPage } from '../../lib/start_page.js'
import { bitacoraMain, dateline, markdown, tagLinks } from './parts.js'

/**
 * A Bitácora post's page, `bitacora/<slug>/`: its title, date, lede and tags,
 * and its body.
 *
 * @param {object} options
 * @param {import('../build/post.js').PostData} options.post
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const postPage = ({ post }) => bitacoraMain(html`
  <article class="tw:flex tw:flex-col tw:gap-6">
    <header class="tw:flex tw:flex-col tw:gap-3">
      ${HeadingComponent.render({ tag: 'h1', size: 'display', slots: { default: post.title } })}
      ${dateline(post.date)}
      ${TextComponent.render({ tag: 'p', size: 'large', tone: 'muted', slots: { default: post.lede } })}
      ${tagLinks(post.tags)}
    </header>
    ${markdown(post.html)}
  </article>`)

/**
 * Starts a post's page. Called by the page's entry script, which the
 * `bitacora` Vite plugin writes with the post.
 *
 * @param {Parameters<typeof postPage>[0]} data
 */
export const startPostPage = (data) => startPage(() => postPage(data))
