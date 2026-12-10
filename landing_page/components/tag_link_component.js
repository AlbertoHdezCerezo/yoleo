import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { CounterComponent } from '../../src/lib/ui_framework/components/counter_component.js'
import { LabelComponent } from '../../src/lib/ui_framework/components/label_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TAGS } from '../bitacora/tags.js'
import { pathTo } from '../lib/paths.js'

/**
 * A Bitácora tag as a link to its page (`bitacora/tags/<id>/`): the tag's
 * name in a Label's box, which turns to ink on hover. With a `count`, the
 * number of posts that carry it follows the name, as on the index's list of
 * tags. A set of them goes in a list (`<ul>`, one `<li>` each).
 *
 * @example
 * Webpage.TagLink.render({ values: { tagId: 'story' } })
 * Webpage.TagLink.render({ size: 'large', values: { tagId: 'story', count: 2 } })
 */
export class TagLinkComponent extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:inline-flex')
    // a post's tags are medium; the list of every tag, with their counts, large
    this.variants('size', { medium: '', large: '' }, { default: 'medium' })
    // the tag's id, in TAGS
    this.value('tagId', StimulusValueTypes.String, { default: TAGS[0].id, in: TAGS.map(({ id }) => id) })
    // how many posts carry it; left out, no count is shown
    this.value('count', StimulusValueTypes.Number)
  }

  static template () {
    // `values` is what the caller passed: `count` alone would read its default, 0
    const count = this.values.count === undefined
      ? ''
      : CounterComponent.render({
        // the count reads as part of the tag's words: no box of its own, in the hint colour
        classes: { 'tw:border': false, 'tw:bg-sunk tw:text-ink tw:border-line': false, 'tw:ml-1 tw:font-normal tw:text-hint': true, 'tw:font-semibold': false },
        values: { count: this.count, srText: `${this.count} ${this.count === 1 ? 'post' : 'posts'}` }
      })
    return LinkComponent.render({
      // the Label is the link's look: no underline, and its box turns to ink on hover and focus
      classes: { 'tw:underline': false, 'tw:group': true },
      attributes: { href: pathTo(`bitacora/tags/${this.tagId}/`) },
      slots: {
        default: LabelComponent.render({
          size: this.size,
          classes: { 'tw:font-semibold': false, 'tw:group-hover:border-edge tw:group-hover:text-ink': true },
          slots: { default: html`${TAGS.find(({ id }) => id === this.tagId).name}${count}` }
        })
      }
    })
  }
}
