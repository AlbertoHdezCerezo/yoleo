import { expect, userEvent, waitFor } from 'storybook/test'
import { html, nothing, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { TextInputController } from './text_input_controller.js'

export default { title: 'Common/TextInput', parameters: { layout: 'fullscreen' } }

const SEARCH = 'Search downloads'
const LINK = 'Paste a link to a PDF or EPUB'
const PAPER = 'https://arxiv.org/pdf/1706.03762'
const NAME = 'Attention Is All You Need'
const LONG_NAME = 'Proceedings of the 31st International Conference on Neural Information Processing Systems, Long Beach'
const GIVE_A_NAME = 'Give the document a name.'
// Capped by the viewport: an example's figure is as wide as its content, so a percentage can't shrink it.
const FIELD_WIDTH = 'tw:w-[min(20rem,calc(100vw-7rem))]'
const NAME_WIDTH = 'tw:w-[min(24rem,calc(100vw-7rem))]'
const LONG_WIDTH = 'tw:w-[min(16rem,calc(100vw-7rem))]'

const SEARCH_ICON = { leadingVisual: { values: { name: 'search' } } }
const LINK_ICON = { leadingVisual: { values: { name: 'link' } } }
const CLEAR = { values: { label: 'Clear the search' }, slots: { icon: { values: { name: 'x' } } } }

/** A field as wide as the panels draw it, or as given. */
const sized = (content, width = FIELD_WIDTH) => html`<div class=${width}>${content}</div>`

const search = (args = {}) => sized(TextInputController.render({
  size: 'small',
  ...args,
  values: { type: 'search', label: SEARCH, placeholder: SEARCH, ...args.values },
  slots: { ...SEARCH_ICON, ...args.slots }
}))
const link = (args = {}) => sized(TextInputController.render({
  ...args,
  values: { type: 'url', label: 'Link to a PDF or EPUB', placeholder: LINK, ...args.values },
  slots: { ...LINK_ICON, ...args.slots }
}))
const site = (args = {}) => sized(TextInputController.render({
  ...args,
  values: { label: 'Site', placeholder: 'e.g. arxiv.org', ...args.values }
}))

/**
 * The name editable in place, as New download draws it (Fn04, Fn19). Plain markup stands in for the
 * horizontal FormControl (#71), which gives the label and the validation message.
 *
 * @param {{ id: string, value?: string, message?: string }} options
 */
const name = ({ id, value = NAME, message }) => html`
  <div class=${`tw:flex tw:items-start tw:gap-3 ${NAME_WIDTH}`}>
    <label for=${id} class="tw:w-16 tw:shrink-0 tw:pt-1.5 tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">Name</label>
    <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1">
      ${TextInputController.render({
        variant: 'inPlace',
        invalid: Boolean(message),
        values: { inputId: id, value, describedby: message ? `${id}-message` : '' }
      })}
      ${message ? html`<p id=${`${id}-message`} class="tw:m-0 tw:font-ui tw:text-xs tw:font-medium tw:text-danger">${message}</p>` : nothing}
    </div>
  </div>`

/**
 * A list's search with Clear, with the view that owns the query stood in for: it keeps the query in step
 * with the `input` events, and Clear empties it, renders again and gives focus back to the field.
 *
 * @param {string} query the starting query
 * @returns {HTMLDivElement}
 */
const searchWithClear = (query) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = (value) => render(search({ values: { value }, slots: { trailingAction: CLEAR } }), container)
  container.addEventListener('input', ({ target }) => draw(target.value))
  container.addEventListener('click', ({ target }) => {
    if (!target.closest('button')) return
    draw('')
    container.querySelector('input').focus()
  })
  draw(query)
  return container
}

const sizes = () => column(
  example('Small · 30px · list headers', search()),
  example('Medium · 38px · panels and dialogs (default)', link()),
  example('Large · 44px · on the sheet only', link({ size: 'large' })))

const visuals = () => column(
  example('Leading visual · search (Dp07)', search()),
  example('Leading visual · link (Fn04)', link()),
  example('Trailing visual', site({ values: { value: 'arxiv.org' }, slots: { trailingVisual: { values: { name: 'globe' } } } })),
  example('Trailing action · Clear', searchWithClear('arxiv')))

const states = ({ focus = false } = {}) => column(
  example('Placeholder', link()),
  example('With a value', link({ values: { value: PAPER } })),
  focus ? example('Focus · reached with Tab', link({ values: { value: PAPER, inputId: 'focus-me' } })) : nothing,
  example('Invalid (Fn10)', link({ invalid: true, values: { value: 'arxiv.org/abs' } })),
  example('Inactive', link({ inactive: true, values: { value: PAPER } })),
  example('Read-only', link({ readonly: true, values: { value: PAPER } })))

const inPlace = prefix => column(
  example('At rest (Fn04)', name({ id: `${prefix}-name` })),
  example('Empty and invalid (Fn19)', name({ id: `${prefix}-name-invalid`, value: '', message: GIVE_A_NAME })))

/** Focuses the field with that id, so the preview shows its focus edge (`:focus-visible` on a text field). */
const focus = async (canvas, id) => {
  const input = canvas.querySelector(`#${id}`)
  input.focus()
  await waitFor(() => expect(canvas.ownerDocument.activeElement).toBe(input))
}

export const Overview = {
  render: () => showcase(section({
    title: 'TextInput',
    description: 'A one-line text field with the ink edge of anything you can touch: three sizes, a leading icon, a ' +
      'trailing icon or action, and the states invalid, inactive and read-only. The name editable in place is the ' +
      'same field without a box at rest. On the light side, the focused field shows the 2px edge.'
  }, appearances(appearance => html`
    ${group('Sizes', sizes())}
    ${group('Visuals', visuals())}
    ${group('States', states({ focus: appearance === 'light' }))}
    ${group('Editable in place', inPlace(appearance))}`))),
  play: ({ canvasElement }) => focus(canvasElement, 'focus-me')
}

export const Playground = playground(TextInputController, {
  args: { label: SEARCH, placeholder: SEARCH },
  frame: component => sized(component)
})

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (30px) in list headers, for the search; medium (38px, the default) in panels and dialogs; ' +
      'large (44px), on the sheet only. Every size is above the 24px target size.'
  }, sizes()))
}

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'Invalid draws a red edge, and a message says what to do. Inactive stays in the Tab order but ' +
      'can\'t be changed; read-only can be selected and copied. Both have the page fill and a gray edge.'
  }, appearances(() => states())))
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Reached with Tab, the 1px edge grows to 2px, as on buttons; an invalid field\'s grows red. ' +
      'The story presses Tab to the invalid field, then Shift+Tab back to the first.'
  }, column(
    example('Focus', link({ values: { value: PAPER, inputId: 'focus-default' } })),
    example('Focus · invalid', link({ invalid: true, values: { value: 'arxiv.org/abs', inputId: 'focus-invalid' } }))))),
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

export const Search = {
  render: () => showcase(section({
    title: 'Search',
    description: 'The search on top of every list (Dp07): small, with the search icon, named by its label, which ' +
      'matches the placeholder. Chrome\'s own clear button is hidden, so it looks the same in Firefox.'
  }, appearances(() => column(
    example('Empty', search()),
    example('With a query', search({ values: { value: 'arxiv' } }))))))
}

export const Link = {
  render: () => showcase(section({
    title: 'Link',
    description: '"Paste a link" on New download (Fn04): medium, with the link icon, `type: \'url\'`.'
  }, appearances(() => column(
    example('Empty', link()),
    example('Pasted', link({ values: { value: PAPER } }))))))
}

export const TrailingVisual = {
  name: 'Trailing visual',
  render: () => showcase(section({
    title: 'Trailing visual',
    description: 'An icon inside the right edge. It is decoration, hidden from screen readers: the label says the rest.'
  }, appearances(() => column(
    example('Trailing visual', site({ values: { value: 'arxiv.org' }, slots: { trailingVisual: { values: { name: 'globe' } } } }))))))
}

export const TrailingAction = {
  name: 'Trailing action',
  render: () => showcase(section({
    title: 'Trailing action',
    description: 'An invisible small IconButton inside the right edge, its own Tab stop, named by its tooltip. ' +
      'Here Clear empties the search and gives focus back to the field, as a view does.'
  }, column(example('Clear', searchWithClear(''))))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('input')
    await userEvent.type(input, 'arxiv')
    expect(input.value).toBe('arxiv')
    await userEvent.click(canvasElement.querySelector('button'))
    await waitFor(() => expect(input.value).toBe(''))
    expect(canvasElement.ownerDocument.activeElement).toBe(input)
  }
}

export const InPlace = {
  name: 'In place',
  render: () => showcase(section({
    title: 'In place',
    description: 'The document\'s name on New download, editable in place: text over a dashed line at rest, a gray ' +
      'box when you point at it, the 2px ink edge when focused. Left empty, it turns red with a message (Fn19).'
  }, appearances(appearance => column(
    example('At rest (Fn04)', name({ id: `rest-${appearance}` })),
    example('Focused', name({ id: `focused-${appearance}` })),
    example('Empty and invalid (Fn19)', name({ id: `invalid-${appearance}`, value: '', message: GIVE_A_NAME })))))),
  play: ({ canvasElement }) => focus(canvasElement, 'focused-light')
}

export const LongValue = {
  name: 'Long value',
  render: () => showcase(section({
    title: 'Long value',
    description: 'A value longer than the field is cut with … at rest; focused, it shows the text from the caret, ' +
      'and scrolls. Screen readers always read all of it.'
  }, column(
    example('At rest', sized(TextInputController.render({ variant: 'inPlace', values: { label: 'Name', value: LONG_NAME } }), LONG_WIDTH)),
    example('Focused', sized(TextInputController.render({ variant: 'inPlace', values: { label: 'Name', value: LONG_NAME, inputId: 'long-focused' } }), LONG_WIDTH)),
    example('At rest · search', search({ values: { value: LONG_NAME } }))))),
  play: ({ canvasElement }) => focus(canvasElement, 'long-focused')
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every size, visual and state on a dark page. Colours are theme tokens, so the field follows the ' +
      'appearance.'
  }, html`
    ${group('Sizes', sizes())}
    ${group('Visuals', visuals())}
    ${group('States', states({ focus: true }))}
    ${group('Editable in place', inPlace('dark-page'))}`)),
  play: ({ canvasElement }) => focus(canvasElement, 'focus-me')
}
