import { playground } from '../../.storybook/playground.js'
import { section, showcase } from '../../.storybook/showcase.js'
import { HeroComponent } from './hero_component.js'

export default { title: 'Webpage/Hero', parameters: { layout: 'fullscreen' } }

export const Overview = {
  render: () => showcase(section({
    title: 'Hero',
    description: 'The top of the landing page: what YoLeo is, the headline in the display size, how it works in a ' +
      'line, "Add to your browser" and "See how it works", then the guided demo (Webpage.HeroDemo). Switch light ' +
      'and dark with the toolbar’s Appearance.'
  }, HeroComponent.render({ id: 'hero' })))
}

export const Playground = playground(HeroComponent, { args: { id: 'playground-hero' } })
