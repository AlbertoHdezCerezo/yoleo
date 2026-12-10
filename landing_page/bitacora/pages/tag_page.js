import '../../../src/app/styles/fonts.js'
import '../../styles.css'
import { html } from 'lit-html'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../src/lib/ui_framework/components/link_component.js'
import { startPage } from '../../lib/start_page.js'
import { pathTo } from '../../lib/paths.js'
import { bitacoraMain, postSummary } from './parts.js'

/**
 * Starts a tag's page, `bitacora/tags/<id>/`: the posts that carry it,
 * newest first. Called by the page's entry script, which the `bitacora` Vite
 * plugin writes with the tag and its posts.
 *
 * @param {object} options
 * @param {{ id: string, name: string }} options.tag
 * @param {import('../build/post.js').PostData[]} options.posts
 */
export const startTagPage = ({ tag, posts }) => startPage(() => bitacoraMain(html`
  ${LinkComponent.render({ attributes: { href: pathTo('bitacora/') }, slots: { default: 'The Bitácora' } })}
  ${HeadingComponent.render({ tag: 'h1', size: 'display', slots: { default: `Posts tagged ${tag.name}` } })}
  <section aria-label="Posts" class="tw:flex tw:flex-col tw:gap-6">${posts.map((post) => postSummary(post, 'h2'))}</section>`))
