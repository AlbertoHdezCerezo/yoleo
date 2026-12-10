import { html } from 'lit-html'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../src/lib/ui_framework/components/link_component.js'
import { startPage } from '../../lib/start_page.js'
import { pathTo } from '../../lib/paths.js'
import { bitacoraMain, postSummary } from './parts.js'

/**
 * A tag's page, `bitacora/tags/<id>/`: the posts that carry it, newest first.
 *
 * @param {object} options
 * @param {{ id: string, name: string }} options.tag
 * @param {import('../build/post.js').PostData[]} options.posts
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const tagPage = ({ tag, posts }) => bitacoraMain(html`
  ${LinkComponent.render({ attributes: { href: pathTo('bitacora/') }, slots: { default: 'The Bitácora' } })}
  ${HeadingComponent.render({ tag: 'h1', size: 'display', slots: { default: `Posts tagged ${tag.name}` } })}
  <section aria-label="Posts" class="tw:flex tw:flex-col tw:gap-6">${posts.map((post) => postSummary(post, 'h2'))}</section>`)

/**
 * Starts a tag's page. Called by the page's entry script, which the
 * `bitacora` Vite plugin writes with the tag and its posts.
 *
 * @param {Parameters<typeof tagPage>[0]} data
 */
export const startTagPage = (data) => startPage(() => tagPage(data))
