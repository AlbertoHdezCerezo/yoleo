import '../../../src/app/styles/fonts.js'
import '../../styles.css'
import { html } from 'lit-html'
import { HeadingComponent } from '../../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { startPage } from '../../lib/start_page.js'
import { bitacoraMain, dateline, markdown, tagLinks } from './parts.js'

/**
 * Starts a Bitácora post's page, `bitacora/<slug>/`: its title, date, lede
 * and tags, and its body. Called by the page's entry script, which the
 * `bitacora` Vite plugin writes with the post.
 *
 * @param {object} options
 * @param {import('../build/post.js').PostData} options.post
 */
export const startPostPage = ({ post }) => startPage(() => bitacoraMain(html`
  <article class="tw:flex tw:flex-col tw:gap-6">
    <header class="tw:flex tw:flex-col tw:gap-3">
      ${HeadingComponent.render({ tag: 'h1', size: 'display', slots: { default: post.title } })}
      ${dateline(post.date)}
      ${TextComponent.render({ tag: 'p', size: 'large', tone: 'muted', slots: { default: post.lede } })}
      ${tagLinks(post.tags)}
    </header>
    ${markdown(post.html)}
  </article>`))
