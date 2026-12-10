import { html } from 'lit-html'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { PostSummaryComponent } from '../../components/post_summary_component.js'
import { startPage } from '../../lib/start_page.js'
import { backToBitacora, feedLine, pageTitle, partHeading, tagList, withSections } from './parts.js'

/**
 * A tag's page, `bitacora/tags/<id>/`: the posts that carry it, newest
 * first, then every tag in use, so a reader can move on to another.
 *
 * @param {object} options
 * @param {{ id: string, name: string }} options.tag
 * @param {import('../build/post.js').PostData[]} options.posts the posts that carry it
 * @param {import('../build/bitacora.js').TagCount[]} options.tags every tag in use, with its count
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const tagPage = ({ tag, posts, tags }) => withSections({
  label: 'Bitácora',
  sections: [{ id: 'posts', title: 'Posts' }, { id: 'tags', title: 'Tags' }],
  content: html`
    ${backToBitacora()}
    <div class="tw:mt-6">${pageTitle({ eyebrow: 'Tag', title: tag.name })}</div>
    ${TextComponent.render({
      tag: 'p',
      font: 'ui',
      size: 'large',
      tone: 'muted',
      classes: 'tw:mt-4',
      slots: { default: `${posts.length} ${posts.length === 1 ? 'post' : 'posts'} tagged ${tag.name}, newest first.` }
    })}
    <section aria-labelledby="posts">
      ${partHeading({ id: 'posts', title: 'Posts' })}
      ${posts.map((post) => PostSummaryComponent.render({ values: { post, level: 3 } }))}
    </section>
    <section aria-labelledby="tags" class="tw:flex tw:flex-col tw:gap-4">
      ${partHeading({ id: 'tags', title: 'Tags' })}
      ${tagList(tags, 'large')}
    </section>
    ${feedLine()}`
})

/**
 * Starts a tag's page. Called by the page's entry script, which the
 * `bitacora` Vite plugin writes with the tag and its posts.
 *
 * @param {Parameters<typeof tagPage>[0]} data
 */
export const startTagPage = (data) => startPage(() => tagPage(data))
