import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import Card from '../common/card_controller.js'
import Heading from '../common/heading_controller.js'
import Text from '../common/text_controller.js'
import SetupSteps from './setup_steps_controller.js'

export default { title: 'Pairing/SetupSteps', parameters: { layout: 'fullscreen' } }

// The wizard's three steps (decision 3). Step 2 has no name yet: the wizard's ticket names it, and this placeholder goes.
const FIRST = { current: 1, total: 3, title: 'Step 1 of 3 · Pairing code' }
const SECOND = { current: 2, total: 3, title: 'Step 2 of 3 · Second step' }
const LAST = { current: 3, total: 3, title: 'Step 3 of 3 · Done' }

// The width inside the 520px wizard card with the board's 32px side padding (SetupWizardCard's), never wider than the canvas. In appearances(), light and dark sit
// side by side from md up, so each is also capped to half the window: a fixed width alone would set the example's
// smallest width and spill into the other half.
const WIDTH = 'tw:w-[456px] tw:max-w-[calc(100vw-6rem)]'
const CARD_WIDTH = 'tw:w-[520px] tw:max-w-[calc(100vw-6rem)]'
const HALF = 'tw:md:max-w-[calc(50vw-5rem)]'

/**
 * @param {unknown} content what SetupSteps.render() returns
 * @returns {import('lit-html').TemplateResult} the steps at the card's inner width
 */
const inCardWidth = content => html`<div class=${WIDTH}>${content}</div>`

/**
 * @param {object} values SetupSteps values
 * @returns {import('lit-html').TemplateResult} the steps at the card's inner width, in one half of appearances()
 */
const steps = values => html`<div class="${WIDTH} ${HALF}">${SetupSteps.render({ values })}</div>`

export const Overview = {
  render: () => showcase(section({
    title: 'SetupSteps',
    description: 'The top of the pairing wizard’s card: the step in words, then a bar with one segment per step, the ' +
      'steps reached in ink and the rest on the track.'
  }, appearances(() => html`
    ${group('Steps', column(
      example('First step · PairP3', steps(FIRST)),
      example('Last step · every segment filled', steps(LAST))))}`)))
}

export const Playground = playground(SetupSteps, {
  args: FIRST,
  frame: inCardWidth
})

export const Steps = {
  render: () => showcase(section({
    title: 'Steps',
    description: 'Each step of the three-step wizard: the eyebrow says which, and the bar fills one segment more.'
  }, appearances(() => column(
    example('Step 1 of 3 · Pairing code (PairP3)', steps(FIRST)),
    example('Step 2 of 3 · named by the wizard’s ticket', steps(SECOND)),
    example('Step 3 of 3 · Done', steps(LAST))))))
}

/**
 * The wizard's card as PairP3 draws it: the steps on top, then the card's heading and a sentence. The wizard card's
 * ticket (SetupWizardCard) builds the real one. A div rather than a section: the light and dark cards would be two
 * landmarks with the same name, which axe's landmark-unique refuses.
 *
 * @returns {import('lit-html').TemplateResult}
 */
const wizardCard = () => Card.render({
  padding: 'spacious',
  classes: `${CARD_WIDTH} ${HALF} tw:shadow-hard`,
  slots: {
    default: html`
      <div class="tw:flex tw:flex-col tw:gap-6">
        ${SetupSteps.render({ values: FIRST })}
        <div class="tw:flex tw:flex-col tw:gap-2">
          ${Heading.render({ tag: 'h2', slots: { default: 'Connect YoLeo to your reMarkable' } })}
          ${Text.render({ tone: 'muted', slots: { default: 'YoLeo sends documents to your tablet through your reMarkable account. Pair it once; you won’t need to do it again on this browser.' } })}
        </div>
      </div>`
  }
})

export const InUse = {
  name: 'In use',
  render: () => showcase(section({
    title: 'In use',
    description: 'On top of the 520px wizard card, above its heading, as on PairP3.'
  }, appearances(() => example('Pairing code · PairP3', wizardCard()))))
}
