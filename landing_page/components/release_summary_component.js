import { unsafeHTML } from 'lit-html/directives/unsafe-html.js'
import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { formatDate } from '../lib/dates.js'
import { MarkdownContentComponent } from './markdown_content_component.js'

/**
 * A YoLeo release in a list of them (the Bitácora's index, the landing page's
 * Bitácora section): its version, its date and what it is ("First public
 * version"), its highlights and, where `showsNotes`, its notes. Rendered
 * with the release's id (`release-1.0.0`), which the Bitácora's links lead
 * to. A rule under it parts it from the next.
 *
 * @example
 * Webpage.ReleaseSummary.render({ id: release.id, values: { release, level: 3 } })
 */
export class ReleaseSummaryComponent extends BaseComponent {
  static {
    this.defaultTag('article', { allowed: ['article'] })
    this.classes('tw:flex tw:flex-col tw:gap-1.5 tw:py-4.5 tw:border-b tw:border-line tw:scroll-mt-16 tw:md:scroll-mt-6')
    // the release as the build hands it to the page (ReleaseData)
    this.value('release', StimulusValueTypes.Object)
    // its title's heading level, one under the part of the page it is in
    this.value('level', StimulusValueTypes.Number, { default: 3, in: [2, 3, 4] })
    // whether its notes follow the highlights: on the Bitácora's index, not on the landing page
    this.value('showsNotes', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    const { version, date, title, highlights, html: notes } = this.release
    return html`
      <div class="tw:flex tw:flex-wrap tw:items-baseline tw:gap-x-2.5">
        ${HeadingComponent.render({
          tag: `h${this.level}`,
          size: 'small',
          classes: { 'tw:font-medium': false, 'tw:font-semibold': true },
          slots: { default: `YoLeo ${version}` }
        })}
        ${TextComponent.render({
          font: 'ui',
          size: 'mediumSmall',
          tone: 'hint',
          slots: { default: html`<time datetime=${date}>${formatDate(date)}</time> · ${title}` }
        })}
      </div>
      <ul class="tw:m-0 tw:pl-4.5 tw:list-disc tw:text-ink-muted">
        ${highlights.map((highlight) => html`<li>${TextComponent.render({ font: 'ui', size: 'large', tone: 'muted', slots: { default: highlight } })}</li>`)}
      </ul>
      ${this.showsNotes && notes
        // unsafeHTML is safe here: the notes come from the Markdown in this repository, rendered at build time.
        ? MarkdownContentComponent.render({ classes: 'tw:mt-2', slots: { default: unsafeHTML(notes) } })
        : ''}`
  }
}
