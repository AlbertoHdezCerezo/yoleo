import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import { CounterController } from './counter_controller.js'
import { EyebrowController } from './eyebrow_controller.js'
import { HeadingController } from './heading_controller.js'

export default { title: 'Common/Eyebrow', parameters: { layout: 'fullscreen' } }

// As on Cp01: the eyebrow names the section from inside its heading, a count at the end.
const inASectionHeading = () => html`
  <h3 class="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:w-64">
    ${EyebrowController.render({ slots: { default: 'Sites' } })}
    ${CounterController.render({ classes: 'tw:ml-auto', values: { count: 4 } })}
  </h3>`

const aboveAHeading = () => HeadingController.render({
  tag: 'h3',
  size: 'large',
  slots: { default: html`${EyebrowController.render({ classes: 'tw:block tw:mb-2', slots: { default: 'Step 2 of 4 · Pairing code' } })} Connect YoLeo to your reMarkable` }
})

const uses = () => examples(
  example('Naming a section, inside its heading', inASectionHeading()),
  example('A kicker, inside the heading', aboveAHeading()))

export const Overview = {
  render: () => showcase(
    section({
      title: 'Eyebrow',
      description: 'A small caps label that names a section or sits above a title. Written in sentence case: the capitals are only CSS.'
    }, appearances(uses)))
}

export const Playground = playground(EyebrowController, { args: { slots: { default: 'On this page' } } })

export const InASectionHeading = {
  render: () => showcase(
    section({
      title: 'In a section heading',
      description: 'Inside the section’s own heading element, so screen readers list the section by its name.'
    }, example('h3 with an eyebrow and a count', inASectionHeading())))
}

export const AboveAHeading = {
  render: () => showcase(
    section({
      title: 'Above a heading',
      description: 'A span inside the heading, so the heading reads in one piece and nothing related comes before it.'
    }, example('Kicker in an h3', aboveAHeading())))
}

export const AsAParagraph = {
  render: () => showcase(
    section({ title: 'As a paragraph', description: 'A label on its own line that names nothing in the outline.' },
      example('tag: p', EyebrowController.render({ tag: 'p', slots: { default: 'Site configurations' } }))))
}
