import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { pathTo } from '../lib/paths.js'
import { PostSummaryComponent } from './post_summary_component.js'
import { ReleaseSummaryComponent } from './release_summary_component.js'

/**
 * The landing page's Bitácora section: what the Bitácora is, a button that
 * opens it, and the newest releases beside the newest posts, half and half
 * (stacked on phones), each column with a link to all of them on the
 * Bitácora's index. The build hands the page the newest of each
 * (`virtual:bitacora/latest`).
 *
 * @example
 * import { posts, releases } from 'virtual:bitacora/latest'
 * Webpage.Bitacora.render({ id: 'bitacora', values: { posts, releases } })
 */
export class BitacoraComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes(`${CONTAINER} tw:py-16 tw:md:py-20 tw:scroll-mt-6`)
    this.aria({ labelledby: ({ id }) => `${id}-title` })
    // the newest posts and releases, as the build hands them to the page (PostData, ReleaseData)
    this.value('posts', StimulusValueTypes.Array, { default: [] })
    this.value('releases', StimulusValueTypes.Array, { default: [] })
  }

  static template () {
    const column = ({ id, title, all, items }) => html`
      <div class="tw:min-w-0">
        <div class="tw:flex tw:items-baseline tw:gap-3 tw:pb-3 tw:border-b tw:border-edge">
          ${HeadingComponent.render({ tag: 'h3', size: 'small', id, classes: { 'tw:flex-1': true, 'tw:font-medium': false, 'tw:font-semibold': true }, slots: { default: title } })}
          ${LinkComponent.render({
            variant: 'action',
            classes: { 'tw:font-semibold': false, 'tw:text-sm': true },
            attributes: { href: pathTo(all.path) },
            slots: { default: all.label, trailingVisual: { values: { name: 'arrow-right' } } }
          })}
        </div>
        ${items}
      </div>`
    return html`
      <div class="tw:flex tw:flex-wrap tw:items-end tw:gap-4 tw:mb-8">
        <div class="tw:flex-[1_1_320px]">
          ${HeadingComponent.render({
            tag: 'h2',
            id: `${this.id}-title`,
            size: 'display',
            slots: {
              default: html`${EyebrowComponent.render({ classes: { 'tw:block tw:mb-2': true, 'tw:text-hint': false, 'tw:text-ink-muted': true }, slots: { default: 'Bitácora' } })}The Bitácora`
            }
          })}
          ${TextComponent.render({
            tag: 'p',
            font: 'ui',
            size: 'large',
            tone: 'muted',
            classes: 'tw:mt-2 tw:max-w-140',
            slots: { default: 'The project’s log book: what changes in each release, and notes on how YoLeo is made.' }
          })}
        </div>
        ${ButtonComponent.render({ tag: 'a', attributes: { href: pathTo('bitacora/') }, slots: { default: 'Open the Bitácora' } })}
      </div>
      <div class="tw:grid tw:gap-x-12 tw:gap-y-8 tw:md:grid-cols-2">
        ${column({
          id: `${this.id}-releases`,
          title: 'Releases',
          all: { path: 'bitacora/#releases', label: 'All releases' },
          items: this.releases.map((release) => ReleaseSummaryComponent.render({ id: `${this.id}-${release.id}`, values: { release, level: 4 } }))
        })}
        ${column({
          id: `${this.id}-posts`,
          title: 'Posts',
          all: { path: 'bitacora/#posts', label: 'All posts' },
          items: this.posts.map((post) => PostSummaryComponent.render({ values: { post, level: 4 } }))
        })}
      </div>`
  }
}
