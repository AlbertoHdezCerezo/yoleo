import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { html, nothing } from '../../lib/ui_framework/index.js'
import { CodeInputController } from './code_input_controller.js'

export default { title: 'Common/CodeInput', parameters: { layout: 'fullscreen' } }

// Made-up codes only: a pairing code is a secret (SE-5).
const FULL_CODE = 'ABCD1234'
const HALF_CODE = 'ABCD'
const PASTED_CODE = 'abcd-1234'

const CAPTION = 'Letters and numbers. Capitals or not, it doesn\'t matter.'
const FAILURE = 'This code didn\'t work. Check the characters, or get a new code.'

/**
 * The code field as set-up step 2 shows it. Plain markup stands in for
 * FormControl (#71), which gives the label, the caption and the message.
 *
 * @param {{ id: string, message?: string } & Record<string, unknown>} options the input's id, the validation
 *   message, and CodeInput's variants
 */
const field = ({ id, message, ...variants }) => html`
  <div class="tw:flex tw:flex-col tw:gap-2">
    <label for=${id} class="tw:text-sm tw:font-semibold">Pairing code</label>
    ${CodeInputController.render({
      ...variants,
      invalid: Boolean(message),
      values: { inputId: id, describedby: [`${id}-caption`, message && `${id}-message`].filter(Boolean).join(' ') }
    })}
    <p id=${`${id}-caption`} class="tw:m-0 tw:text-xs tw:text-ink-muted">${CAPTION}</p>
    ${message ? html`<p id=${`${id}-message`} class="tw:m-0 tw:text-xs tw:font-medium tw:text-danger">${message}</p>` : nothing}
  </div>`

/**
 * Fills fields as if the code were pasted: a template can't hold the code,
 * so the stories write it into the input, as the browser does.
 *
 * @param {HTMLElement} canvas
 * @param {Record<string, string>} codes input id → made-up code
 */
const fill = async (canvas, codes) => {
  Object.entries(codes).forEach(([id, code]) => {
    const input = canvas.querySelector(`#${id}`)
    input.value = code
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
  })
  await waitFor(() => Object.entries(codes).forEach(([id, code]) => {
    expect(lettersOf(canvas.querySelector(`#${id}`))).toBe(code)
  }))
}

/** @returns {HTMLElement[]} the boxes of the code field with that input */
const boxesOf = input => [...input.parentElement.querySelectorAll('[data-active]')]
const lettersOf = input => boxesOf(input).map(box => box.textContent).join('')

/** The states of the agreed screens, in set-up step 2. */
const states = prefix => column(
  example('Empty', field({ id: `${prefix}-empty` })),
  example('Typing · four characters in, focused (PairW2)', field({ id: `${prefix}-typing`, focused: true })),
  example('Full', field({ id: `${prefix}-full` })),
  example('Inactive · while connecting (PairS1)', field({ id: `${prefix}-inactive`, inactive: true })),
  example('Invalid · the code didn\'t work (PairS2)', field({ id: `${prefix}-invalid`, message: FAILURE })))

/** @returns {Record<string, string>} the code each state's field holds */
const codesOf = prefix => ({
  [`${prefix}-typing`]: HALF_CODE,
  [`${prefix}-full`]: FULL_CODE,
  [`${prefix}-inactive`]: FULL_CODE,
  [`${prefix}-invalid`]: FULL_CODE
})

export const Overview = {
  render: () => showcase(section({
    title: 'CodeInput',
    description: 'The pairing code from my.remarkable.com: one field drawn as eight boxes, in two halves of four. ' +
      'Typing fills the next box, Backspace empties the one before, pasting fills them all.'
  }, appearances(appearance => group('States', states(appearance))))),
  play: ({ canvasElement }) => fill(canvasElement, { ...codesOf('light'), ...codesOf('dark') })
}

export const Playground = {
  ...playground(CodeInputController, {
    args: { label: 'Pairing code' },
    // positions the component keeps itself, from the input's caret
    argTypes: { caret: { table: { disable: true } }, selectionEnd: { table: { disable: true } } }
  }),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('input'))
    await userEvent.paste(PASTED_CODE)
  }
}

export const Empty = {
  render: () => showcase(section({
    title: 'Empty',
    description: 'Eight empty boxes. Clicking any of them, or the label, focuses the field, with the caret in the first box.'
  }, column(example('Empty', field({ id: 'empty' })))))
}

export const Typing = {
  render: () => showcase(section({
    title: 'Typing',
    description: 'Each character fills the box under the caret, and the focus edge moves to the next one. ' +
      'Backspace empties the box before the caret. Spaces and hyphens are dropped.'
  }, column(example('Four characters typed, then Backspace', field({ id: 'typing' }))))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('#typing')
    await userEvent.type(input, 'ab-cd')
    await waitFor(() => expect(lettersOf(input)).toBe('abcd'))
    expect(boxesOf(input)[4].dataset.active).toBe('true')
    await userEvent.keyboard('{Backspace}')
    await waitFor(() => expect(lettersOf(input)).toBe('abc'))
    expect(boxesOf(input)[3].dataset.active).toBe('true')
  }
}

export const Paste = {
  render: () => showcase(section({
    title: 'Paste',
    description: 'Pasting or autofill fills every box at once, with or without spaces and hyphens. ' +
      'The boxes show capitals; the field keeps the case the code came in.'
  }, column(example(`"${PASTED_CODE}" pasted`, field({ id: 'paste' }))))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('#paste')
    await userEvent.click(input)
    await userEvent.paste(PASTED_CODE)
    await waitFor(() => expect(input.value).toBe('abcd1234'))
    expect(lettersOf(input)).toBe('abcd1234')
    expect(boxesOf(input).map(box => window.getComputedStyle(box).textTransform)).toEqual(Array(8).fill('uppercase'))
    expect(boxesOf(input)[7].dataset.active).toBe('true')
  }
}

export const EditALetter = {
  name: 'Edit a letter',
  render: () => showcase(section({
    title: 'Edit a letter',
    description: 'Clicking a filled box selects its character, so the next one typed replaces it.'
  }, column(example('Box 3 clicked, then "x" typed', field({ id: 'edit' }))))),
  play: async ({ canvasElement }) => {
    await fill(canvasElement, { edit: FULL_CODE })
    const input = canvasElement.querySelector('#edit')
    // the input lies over the boxes and takes the press; the box is the one under it
    const box = boxesOf(input)[2].getBoundingClientRect()
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: input,
      coords: { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }
    })
    await waitFor(() => expect(boxesOf(input)[2].dataset.selected).toBe('true'))
    await userEvent.keyboard('x')
    await waitFor(() => expect(lettersOf(input)).toBe('ABxD1234'))
  }
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'While YoLeo connects (PairS1) the code stays as typed, but typing, pasting and clicking change nothing. ' +
      'It is still reached with Tab, and read as unavailable.'
  }, appearances(appearance => column(
    example('Inactive, empty', field({ id: `inactive-empty-${appearance}`, inactive: true })),
    example('Inactive, with the code', field({ id: `inactive-full-${appearance}`, inactive: true })))))),
  play: async ({ canvasElement }) => {
    await fill(canvasElement, { 'inactive-full-light': FULL_CODE, 'inactive-full-dark': FULL_CODE })
    const input = canvasElement.querySelector('#inactive-full-light')
    await userEvent.type(input, 'x')
    await userEvent.paste('wxyz')
    expect(lettersOf(input)).toBe(FULL_CODE)
  }
}

export const Invalid = {
  render: () => showcase(section({
    title: 'Invalid',
    description: 'When the code fails (PairS2), every box turns red and the message under the field says what to do. ' +
      'It stays red until the view clears the message.'
  }, appearances(appearance => column(
    example('Invalid', field({ id: `invalid-${appearance}`, message: FAILURE })),
    example('Invalid, focused', field({ id: `invalid-focused-${appearance}`, message: FAILURE, focused: true })))))),
  play: ({ canvasElement }) => fill(canvasElement, Object.fromEntries(['light', 'dark'].flatMap(appearance => [
    [`invalid-${appearance}`, FULL_CODE],
    [`invalid-focused-${appearance}`, HALF_CODE]
  ])))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every state on a dark page. Colours are theme tokens, so the field follows the appearance.'
  }, group('States', states('dark-page')))),
  play: ({ canvasElement }) => fill(canvasElement, codesOf('dark-page'))
}
