import { expect, userEvent, waitFor } from 'storybook/test'
import { html, nothing, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { SelectController } from './select_controller.js'

export default { title: 'Common/Select', parameters: { layout: 'fullscreen' } }

// Each language in its own name, marked with its language (WCAG 3.1.2).
const LANGUAGES = [['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español']]
const OPTIONS = LANGUAGES.map(([value, name]) => ({ values: { value, lang: value }, slots: { default: name } }))
const NAMES = Object.fromEntries(LANGUAGES)
// Capped by the viewport: an example's figure is as wide as its content, so a percentage can't shrink it.
const FIELD_WIDTH = 'tw:w-[min(20rem,calc(100vw-7rem))]'

/** A field as wide as the set-up card draws it. */
const sized = content => html`<div class=${FIELD_WIDTH}>${content}</div>`

/** The Language select, named by its own label; `values` and the variants as SelectController takes them. */
const language = (args = {}) => sized(SelectController.render({
  ...args,
  values: { label: 'Language', value: 'en', ...args.values },
  slots: { options: OPTIONS }
}))

/**
 * Set-up step 1 (PairW1): the language, above everything else, applied at once. Plain markup stands in for
 * FormControl (#71), which will give the visible label and the caption; the stand-in view applies the
 * language on `change`, renders again with it and says what it applied.
 *
 * @param {string} id the select's id, which the label points at
 * @returns {HTMLDivElement}
 */
const languageStep = (id) => {
  const container = document.createElement('div')
  container.className = `tw:flex tw:flex-col tw:gap-1.5 ${FIELD_WIDTH}`
  const draw = value => render(html`
    <label for=${id} class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">Language</label>
    ${SelectController.render({ values: { inputId: id, value, describedby: `${id}-caption` }, slots: { options: OPTIONS } })}
    <p id=${`${id}-caption`} class="tw:m-0 tw:font-ui tw:text-xs tw:text-ink-muted">Applies at once.</p>
    <p class="tw:m-0 tw:font-ui tw:text-xs tw:text-ink-muted" data-applied>Applied: ${NAMES[value]}</p>`, container)
  container.addEventListener('change', ({ target }) => draw(target.value))
  draw('en')
  return container
}

const sizes = () => column(
  example('Small · 30px', language({ size: 'small' })),
  example('Medium · 38px · set-up step 1 (default)', language()),
  example('Large · 44px · on the sheet only', language({ size: 'large' })))

const states = ({ focus = false } = {}) => column(
  example('Closed', language()),
  focus ? example('Focus · reached with Tab', language({ values: { inputId: 'focus-me' } })) : nothing,
  example('Invalid', language({ invalid: true })),
  example('Inactive', language({ inactive: true })))

/** Focuses the select with that id, so the preview shows its focus edge. */
const focus = async (canvas, id) => {
  const select = canvas.querySelector(`#${id}`)
  select.focus()
  await waitFor(() => expect(canvas.ownerDocument.activeElement).toBe(select))
}

export const Overview = {
  render: () => showcase(section({
    title: 'Select',
    description: 'The browser\'s own select, drawn like a TextInput: the ink edge, the same three sizes and states, ' +
      'and YoLeo\'s chevron instead of the native arrow. The open list is the browser\'s. On the light side, the ' +
      'focused select shows the 2px edge.'
  }, appearances(appearance => html`
    ${group('Sizes', sizes())}
    ${group('States', states({ focus: appearance === 'light' }))}`))),
  play: ({ canvasElement }) => focus(canvasElement, 'focus-me')
}

export const Playground = playground(SelectController, {
  args: { label: 'Language', value: 'en', slots: { options: OPTIONS } },
  // TextInput's options a select refuses, hidden
  argTypes: {
    value: { control: 'select', options: LANGUAGES.map(([value]) => value) },
    ...Object.fromEntries(['variant', 'readonly', 'type', 'placeholder', 'inputmode']
      .map(name => [name, { table: { disable: true } }]))
  },
  frame: component => sized(component)
})

export const Language = {
  render: () => showcase(section({
    title: 'Language',
    description: 'Set-up step 1 (PairW1) asks for the language before anything else, proposed from the browser. ' +
      'The visible label names the select, each language is written in its own name, and a new choice applies at once.'
  }, appearances(appearance => column(example('Set-up step 1 · in a FormControl', languageStep(`language-${appearance}`))))))
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (30px), medium (38px, the default, on set-up step 1) and large (44px, on the sheet only), ' +
      'the sizes of TextInput. Every size is above the 24px target size.'
  }, sizes()))
}

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'Invalid draws a red edge. Inactive is the one native disabled field: a select can\'t be made ' +
      'read-only, so it leaves the Tab order, with the page fill, a gray edge and a gray chevron.'
  }, appearances(() => states())))
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Reached with Tab, the 1px edge grows to 2px, as on every field; an invalid select\'s grows red. ' +
      'The story presses Tab to the invalid select, then Shift+Tab back to the first.'
  }, column(
    example('Focus', language({ values: { inputId: 'focus-default' } })),
    example('Focus · invalid', language({ invalid: true, values: { inputId: 'focus-invalid' } }))))),
  play: async ({ canvasElement }) => {
    const document = canvasElement.ownerDocument
    const [first, invalid] = ['focus-default', 'focus-invalid'].map(id => canvasElement.querySelector(`#${id}`))
    await userEvent.tab()
    await userEvent.tab()
    await waitFor(() => expect(document.activeElement).toBe(invalid))
    await userEvent.tab({ shift: true })
    await waitFor(() => expect(document.activeElement).toBe(first))
  }
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab reaches the select; Space, Enter or Alt+↓ open the list; the arrows and the first letters ' +
      'choose; Escape closes. Each choice fires change, and the step applies it at once. The story tabs to the ' +
      'select and picks Deutsch as the list does (a simulated arrow key can\'t move a native select).'
  }, column(example('Set-up step 1', languageStep('language-keyboard'))))),
  play: async ({ canvasElement }) => {
    const select = canvasElement.querySelector('#language-keyboard')
    await userEvent.tab()
    await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(select))
    await userEvent.selectOptions(select, 'de')
    await waitFor(() => expect(select.value).toBe('de'))
    await waitFor(() => expect(canvasElement.querySelector('[data-applied]').textContent).toBe('Applied: Deutsch'))
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every size and state on a dark page. Colours are theme tokens, and the open list follows the ' +
      'page\'s colour scheme, so it is dark too.'
  }, html`
    ${group('Sizes', sizes())}
    ${group('States', states({ focus: true }))}`)),
  play: ({ canvasElement }) => focus(canvasElement, 'focus-me')
}
