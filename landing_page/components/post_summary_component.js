import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { formatDate } from '../lib/dates.js'
import { pathTo } from '../lib/paths.js'
import { TagLinkComponent } from './tag_link_component.js'

/**
 * A Bitácora post in a list of them (the Bitácora's index, a tag's page, the
 * landing page's Bitácora section): its date and reading time, its title,
 * which leads to its page, its lede and its tags, each a link to the tag's
 * page. A rule under it parts it from the next.
 *
 * @example
 * Webpage.PostSummary.render({ values: { post, level: 3 } })
 */
export class PostSummaryComponent extends BaseComponent {
  static {
    this.defaultTag('article', { allowed: ['article'] })
    this.classes('tw:flex tw:flex-col tw:gap-1.5 tw:py-4.5 tw:border-b tw:border-line')
    // the post as the build hands it to the page (PostData)
    this.value('post', StimulusValueTypes.Object)
    // its title's heading level, one under the part of the page it is in
    this.value('level', StimulusValueTypes.Number, { default: 3, in: [2, 3, 4] })
  }

  static template () {
    const { title, path, date, readingMinutes, lede, tags } = this.post
    return html`
      ${TextComponent.render({
        font: 'ui',
        size: 'mediumSmall',
        tone: 'hint',
        slots: { default: html`<time datetime=${date}>${formatDate(date)}</time> · ${readingMinutes} min read` }
      })}
      ${HeadingComponent.render({
        tag: `h${this.level}`,
        size: 'small',
        classes: { 'tw:font-medium': false, 'tw:font-semibold': true },
        slots: {
          default: LinkComponent.render({
            classes: { 'tw:underline': false, 'tw:no-underline tw:hover:underline': true },
            attributes: { href: pathTo(path) },
            slots: { default: title }
          })
        }
      })}
      ${TextComponent.render({ tag: 'p', font: 'ui', size: 'large', tone: 'muted', slots: { default: lede } })}
      <ul aria-label="Tags" class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-wrap tw:gap-1.5">
        ${tags.map((id) => html`<li>${TagLinkComponent.render({ values: { tagId: id } })}</li>`)}
      </ul>`
  }
}
