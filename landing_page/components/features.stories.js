import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../.storybook/playground.js'
import { section, showcase } from '../../.storybook/showcase.js'
import { FeaturesComponent } from './features_component.js'

export default { title: 'Webpage/Features', parameters: { layout: 'fullscreen' } }

const PICK_ONE = 'Press a feature, or Tab to it and press Enter or Space, to pick it; the arrow keys, Home and End ' +
  'move between the features.'

export const Overview = {
  render: () => showcase(section({
    title: 'Features',
    description: 'The landing page\'s Features section: four features beside a stage, half and half. The picked ' +
      `feature shows its sentence and its demo plays on the stage; below 768px the demo opens under it. ${PICK_ONE}`
  }, FeaturesComponent.render({ id: 'overview' })))
}

export const Playground = playground(FeaturesComponent, { args: { id: 'playground', selected: 1 } })

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'On a dark page. Colours are theme tokens, so the section and its demos follow the appearance.'
  }, FeaturesComponent.render({ id: 'dark', values: { selected: 2 } })))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: `${PICK_ONE} The focus moves without picking; Enter or Space picks the focused feature.`
  }, FeaturesComponent.render({ id: 'keyboard' }))),
  play: async ({ canvasElement }) => {
    const trigger = index => canvasElement.querySelector(`#keyboard-feature-${index}-trigger`)

    trigger(0).focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(trigger(1)).toHaveFocus()
    await expect(trigger(1)).toHaveAttribute('aria-expanded', 'false')

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(trigger(1)).toHaveAttribute('aria-expanded', 'true'))
    await expect(trigger(0)).toHaveAttribute('aria-expanded', 'false')

    await userEvent.keyboard('{End}')
    await expect(trigger(3)).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(trigger(0)).toHaveFocus()
  }
}
