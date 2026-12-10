import { playground } from '../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../.storybook/showcase.js'
import { html } from '../../src/lib/ui_framework/index.js'
import { FeatureItemComponent } from './feature_item_component.js'

export default { title: 'Webpage/FeatureItem', parameters: { layout: 'fullscreen' } }

const TITLE = 'A history you can restore'
const BODY = 'YoLeo keeps every download. Deleted one on the tablet? Send it again, to the same folder, whenever you want.'
const LONG_TITLE = 'Download straight to your reMarkable, choosing the folder it lands in, from any page you read'

// An item fills its column; an example's frame fits its content, so each gets a column's width, within its panel.
const wide = content => html`<div class="tw:w-140 tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-6rem)]">${content}</div>`

const item = (id, { selected = false, number = 2, title = TITLE } = {}) =>
  wide(FeatureItemComponent.render({ id, selected, values: { number }, slots: { title, default: BODY } }))

export const Overview = {
  render: () => showcase(section({
    title: 'FeatureItem',
    description: 'One feature in the Features list: its number and title, a heading holding a button with ' +
      'aria-expanded. Picked, it is raised and shows its sentence; pressing it asks Features to pick it.'
  }, appearances(scheme => column(
    example('Picked', item(`overview-picked-${scheme}`, { selected: true })),
    example('Not picked', item(`overview-not-picked-${scheme}`))))))
}

export const Playground = playground(FeatureItemComponent, {
  args: { id: 'playground', number: 2, slots: { title: TITLE, default: BODY } },
  frame: wide
})

export const LongTitle = {
  render: () => showcase(section({
    title: 'A long title',
    description: 'The title wraps beside its number, on the number\'s baseline, never under it.'
  }, appearances(scheme => column(
    example('Picked', item(`long-picked-${scheme}`, { selected: true, number: 1, title: LONG_TITLE })),
    example('Not picked', item(`long-not-picked-${scheme}`, { number: 1, title: LONG_TITLE }))))))
}
