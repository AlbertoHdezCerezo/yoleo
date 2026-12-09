import { expect, waitFor } from 'storybook/test'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { html } from '../../../lib/ui_framework/index.js'
import { CardComponent } from '../../../lib/ui_framework/components/card_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { PairingCodeBlockComponent } from './pairing_code_block_component.js'

export default { title: 'Pairing/PairingCodeBlock', parameters: { layout: 'fullscreen' } }

// Made-up codes only: a pairing code is a secret (SE-5).
const FULL_CODE = 'ABCD1234'
const HALF_CODE = 'ABCD'

const CAPTION = 'Letters and numbers. Capitals or not, it doesn’t matter.'
const FAILURE = 'This code didn’t work. Check the characters, or get a new code: each one works only once and expires.'
const OTHER_LINES = [
  'Open the page for connecting a new app and get a one-time code.',
  'Enter the eight characters below. The code works once and expires soon.'
]

/** @returns {unknown[]} the three lines of PairP3, the first with a LinkComponent of its own each time */
const instructions = () => [
  html`On a computer, sign in to your reMarkable account at ${LinkComponent.render({
    attributes: { href: 'https://my.remarkable.com' },
    values: { external: true, externalHint: '(opens in a new tab)' },
    slots: { default: 'my.remarkable.com' }
  })}.`,
  ...OTHER_LINES
]

/**
 * The "Pairing code" field as the view passes it.
 *
 * @param {{ connecting?: boolean, failure?: string | null }} [state] connecting (PairS1), or the refusal's words (PairS2)
 * @returns {object} FormControl's options
 */
const code = ({ connecting = false, failure = null } = {}) => ({
  inactive: connecting,
  invalid: Boolean(failure),
  values: { touched: Boolean(failure) },
  slots: {
    label: 'Pairing code',
    codeInput: {},
    caption: connecting || failure ? null : CAPTION,
    validation: failure ? { variant: 'danger', slots: { default: failure } } : null
  }
})

/** The block on a card of up to 520px with the wizard's padding, so it reads as on the boards and narrows with the pane. */
const card = content => CardComponent.render({ padding: 'spacious', classes: 'tw:max-w-130', slots: { default: content } })

/**
 * @param {string} id the block's id: its code's input is `<id>-code-input`
 * @param {{ connecting?: boolean, failure?: string | null }} [state]
 */
const block = (id, state) => card(PairingCodeBlockComponent.render({ id, slots: { instructions: instructions(), code: code(state) } }))

/**
 * Fills the codes as if they were pasted: a template can't hold a code, so
 * the stories write it into the input, as the browser does.
 *
 * @param {HTMLElement} canvas
 * @param {Record<string, string>} codes block id → made-up code
 */
const fill = async (canvas, codes) => {
  const inputOf = id => canvas.querySelector(`#${id}-code-input`)
  const lettersOf = id => [...inputOf(id).parentElement.querySelectorAll('[data-active]')].map(box => box.textContent).join('')
  Object.entries(codes).forEach(([id, value]) => {
    inputOf(id).value = value
    inputOf(id).dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
  })
  await waitFor(() => Object.entries(codes).forEach(([id, value]) => expect(lettersOf(id)).toBe(value)))
}

export const Overview = {
  render: () => showcase(section({
    title: 'PairingCodeBlock',
    description: 'The body of the pairing step: how to get a code at my.remarkable.com, as a numbered list, ' +
      'then the eight-character code field.'
  }, appearances(appearance => example('Typing (PairP3)', block(`overview-${appearance}`))))),
  play: ({ canvasElement }) => fill(canvasElement, { 'overview-light': HALF_CODE, 'overview-dark': HALF_CODE })
}

export const Playground = playground(PairingCodeBlockComponent, {
  // plain words in every line, so the Controls panel can edit them; the stories above show the line with its Link
  args: {
    slots: {
      instructions: ['On a computer, sign in to your reMarkable account at my.remarkable.com.', ...OTHER_LINES],
      code: code()
    }
  },
  frame: component => card(component)
})

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'The states are the field’s: typing sets nothing, connecting makes the code inactive and drops the caption, ' +
      'and a refused code shows the danger message in place of the caption.'
  }, appearances(appearance => column(
    example('Empty', block(`empty-${appearance}`)),
    example('Half typed', block(`half-${appearance}`)),
    example('Connecting · inactive (PairS1)', block(`connecting-${appearance}`, { connecting: true })),
    example('The code didn’t work (PairS2)', block(`refused-${appearance}`, { failure: FAILURE })))))),
  play: ({ canvasElement }) => fill(canvasElement, Object.fromEntries(['light', 'dark'].flatMap(appearance => [
    [`half-${appearance}`, HALF_CODE],
    [`connecting-${appearance}`, FULL_CODE],
    [`refused-${appearance}`, FULL_CODE]
  ])))
}
