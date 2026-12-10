import { html } from 'lit-html'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { MarkdownContentComponent } from '../../components/markdown_content_component.js'
import { startPage } from '../../lib/start_page.js'
import { bitacoraMain, dateline, markdown, postSummary } from './parts.js'

const release = (release) => html`
  <section id=${release.id} aria-labelledby="${release.id}-title" class="tw:flex tw:flex-col tw:gap-2">
    ${HeadingComponent.render({ tag: 'h3', size: 'small', attributes: { id: `${release.id}-title` }, slots: { default: `YoLeo ${release.version}` } })}
    ${dateline(release.date)}
    ${TextComponent.render({ tag: 'p', size: 'large', weight: 'semibold', slots: { default: release.title } })}
    ${MarkdownContentComponent.render({ slots: { default: html`<ul>${release.highlights.map((highlight) => html`<li>${highlight}</li>`)}</ul>` } })}
    ${release.html ? markdown(release.html) : ''}
  </section>`

/**
 * The Bitácora's index, `bitacora/`: its posts and its releases, newest first.
 *
 * @param {object} options
 * @param {import('../build/post.js').PostData[]} options.posts
 * @param {import('../build/release.js').ReleaseData[]} options.releases
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const indexPage = ({ posts, releases }) => bitacoraMain(html`
  ${HeadingComponent.render({ tag: 'h1', size: 'display', slots: { default: 'The Bitácora' } })}
  <section aria-labelledby="posts" class="tw:flex tw:flex-col tw:gap-6">
    ${HeadingComponent.render({ tag: 'h2', size: 'medium', attributes: { id: 'posts' }, slots: { default: 'Posts' } })}
    ${posts.map((post) => postSummary(post, 'h3'))}
  </section>
  <section aria-labelledby="releases" class="tw:flex tw:flex-col tw:gap-6">
    ${HeadingComponent.render({ tag: 'h2', size: 'medium', attributes: { id: 'releases' }, slots: { default: 'Releases' } })}
    ${releases.map(release)}
  </section>`)

/**
 * Starts the index. Called by the page's entry script, which the `bitacora`
 * Vite plugin writes with the data.
 *
 * @param {Parameters<typeof indexPage>[0]} data
 */
export const startIndexPage = (data) => startPage(() => indexPage(data))
