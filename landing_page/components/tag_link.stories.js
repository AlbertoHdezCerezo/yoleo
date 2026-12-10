import { html } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../.storybook/showcase.js'
import { TagLinkComponent } from './tag_link_component.js'

export default { title: 'Webpage/TagLink', parameters: { layout: 'fullscreen' } }

export const Overview = {
  render: () => showcase(section({
    title: 'TagLink',
    description: 'A Bitácora tag as a link to its page, in a Label’s box that turns to ink on hover. Medium in a post’s tags; large, with how many posts carry it, in the list of every tag.'
  }, appearances(() => examples(
    example('Medium', html`<ul class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:gap-1.5">
      <li>${TagLinkComponent.render({ values: { tagId: 'story' } })}</li>
      <li>${TagLinkComponent.render({ values: { tagId: 'how-it-works' } })}</li>
    </ul>`),
    example('Large, with counts', html`<ul class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:gap-1.5">
      <li>${TagLinkComponent.render({ size: 'large', values: { tagId: 'story', count: 1 } })}</li>
      <li>${TagLinkComponent.render({ size: 'large', values: { tagId: 'privacy', count: 3 } })}</li>
    </ul>`)
  ))))
}

export const Playground = playground(TagLinkComponent, { args: { tagId: 'story', count: 2 } })
