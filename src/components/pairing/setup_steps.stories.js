import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { SetupStepsController } from './setup_steps_controller.js'
import { SetupWizardCardController } from './setup_wizard_card_controller.js'

export default { title: 'Pairing/SetupSteps', parameters: { layout: 'fullscreen' } }

// The wizard's three steps (decision 3): signing in, the connection made, and done.
const FIRST = { current: 1, total: 3, title: 'Step 1 of 3 · Sign in' }
const SECOND = { current: 2, total: 3, title: 'Step 2 of 3 · Connected' }
const LAST = { current: 3, total: 3, title: 'Step 3 of 3 · Done' }

// The width inside the 520px wizard card, within its 1px borders and 24px side padding (SetupWizardCard's), never wider
// than the canvas. In appearances(), light and dark sit side by side from md up, so each is also capped to half the
// window: a fixed width alone would set the example's smallest width and spill into the other half.
const WIDTH = 'tw:w-[470px] tw:max-w-[calc(100vw-6rem)]'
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
const steps = values => html`<div class="${WIDTH} ${HALF}">${SetupStepsController.render({ values })}</div>`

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

export const Playground = playground(SetupStepsController, {
  args: FIRST,
  frame: inCardWidth
})

export const Steps = {
  render: () => showcase(section({
    title: 'Steps',
    description: 'Each step of the three-step wizard: the eyebrow says which, and the bar fills one segment more.'
  }, appearances(() => column(
    example('Step 1 of 3 · Sign in (PairP3)', steps(FIRST)),
    example('Step 2 of 3 · Connected (PairS4)', steps(SECOND)),
    example('Step 3 of 3 · Done', steps(LAST))))))
}

/**
 * The wizard's card on step 1, as PairP3 draws it: the steps on top, then the card's heading and a sentence.
 *
 * @returns {import('lit-html').TemplateResult}
 */
const wizardCard = () => SetupWizardCardController.render({
  slots: {
    steps: { values: FIRST },
    heading: 'Connect YoLeo to your reMarkable',
    description: 'YoLeo sends documents to your tablet through your reMarkable account. Connect it once; you won’t need to do it again on this browser.',
    primaryAction: { slots: { default: 'Connect' } }
  }
})

export const InUse = {
  name: 'In use',
  // the light and dark cards are two regions with the same name: a Manager tab shows one
  parameters: { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } },
  render: () => showcase(section({
    title: 'In use',
    description: 'On top of the 520px wizard card, above its heading, as on PairP3.'
  }, appearances(() => example('Sign in · PairP3', wizardCard()))))
}
