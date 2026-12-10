import { html } from 'lit-html'
import { TextComponent } from '../../../src/lib/ui_framework/components/text_component.js'
import { PostSummaryComponent } from '../../components/post_summary_component.js'
import { ReleaseSummaryComponent } from '../../components/release_summary_component.js'
import { startPage } from '../../lib/start_page.js'
import { feedLine, pageTitle, partHeading, tagList, withSections } from './parts.js'

/**
 * The Bitácora's index, `bitacora/`: what the Bitácora is, then its releases,
 * its posts and its tags, each a part the section sidebar leads to. Releases
 * and posts are newest first; each tag shows how many posts carry it.
 *
 * @param {object} options
 * @param {import('../build/post.js').PostData[]} options.posts
 * @param {import('../build/release.js').ReleaseData[]} options.releases
 * @param {import('../build/bitacora.js').TagCount[]} options.tags the tags in use, with their counts
 * @returns {import('lit-html').TemplateResult} what the page shows in its main landmark
 */
export const indexPage = ({ posts, releases, tags }) => withSections({
  label: 'Bitácora',
  sections: [
    ...(releases.length > 0 ? [{ id: 'releases', title: 'Releases' }] : []),
    ...(posts.length > 0 ? [{ id: 'posts', title: 'Posts' }] : []),
    ...(tags.length > 0 ? [{ id: 'tags', title: 'Tags' }] : [])
  ],
  content: html`
    ${pageTitle({ eyebrow: 'Bitácora', title: 'The Bitácora' })}
    ${TextComponent.render({
      tag: 'p',
      font: 'ui',
      size: 'large',
      tone: 'muted',
      classes: 'tw:mt-4 tw:max-w-150',
      slots: { default: 'The project’s log book: what changes in each release, and notes on how YoLeo is made and why it works the way it does.' }
    })}
    ${releases.length > 0
      ? html`<section aria-labelledby="releases">
          ${partHeading({ id: 'releases', title: 'Releases' })}
          ${releases.map((release) => ReleaseSummaryComponent.render({ id: release.id, values: { release, level: 3, showsNotes: true } }))}
        </section>`
      : ''}
    ${posts.length > 0
      ? html`<section aria-labelledby="posts">
          ${partHeading({ id: 'posts', title: 'Posts' })}
          ${posts.map((post) => PostSummaryComponent.render({ values: { post, level: 3 } }))}
        </section>`
      : ''}
    ${tags.length > 0
      ? html`<section aria-labelledby="tags" class="tw:flex tw:flex-col tw:gap-4">
          ${partHeading({ id: 'tags', title: 'Tags' })}
          ${tagList(tags, 'large')}
        </section>`
      : ''}
    ${feedLine()}`
})

/**
 * Starts the index. Called by the page's entry script, which the `bitacora`
 * Vite plugin writes with the data.
 *
 * @param {Parameters<typeof indexPage>[0]} data
 */
export const startIndexPage = (data) => startPage(() => indexPage(data))
