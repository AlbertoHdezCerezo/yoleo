import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { IconButtonController } from './icon_button_controller.js'

export default { title: 'Common/IconButton', parameters: { layout: 'fullscreen' } }

const VARIANTS = [
  ['default', 'Default'],
  ['primary', 'Primary'],
  ['danger', 'Danger'],
  ['invisible', 'Invisible · in rows and headers']
]
const SIZES = [['xsmall', 'Extra small · 24px'], ['small', 'Small · 30px'], ['medium', 'Medium · 38px'], ['large', 'Large · 44px']]
// The row and header actions of the agreed screens, each a verb for what it does.
const ROW_ACTIONS = [
  ['More actions', 'more'],
  ['Rename', 'pencil'],
  ['Move', 'folder-move'],
  ['Pause', 'pause'],
  ['Cancel', 'x'],
  ['Try again', 'retry'],
  ['Close', 'x']
]
const DIRECTIONS = [['s', 'South · the default'], ['n', 'North'], ['e', 'East'], ['w', 'West']]
const DOCUMENTS_URL = 'https://example.com/documents'
const PAUSING = 'Pausing the download'

const iconButton = (label, name, args = {}) => IconButtonController.render({
  ...args,
  values: { label, ...args.values },
  slots: { icon: { values: { name } }, ...args.slots }
})
const pause = (args = {}) => iconButton('Pause', 'pause', args)
// Room for a tooltip to open into, so it never covers an example's caption.
const roomBelow = content => html`<div class="tw:pb-8">${content}</div>`
// The description wraps to two lines; both examples get its room, so their buttons line up.
const roomForTwoLines = content => html`<div class="tw:pb-14">${content}</div>`
const roomAround = content => html`<div class="tw:px-24 tw:py-8">${content}</div>`
const row = buttons => html`<div class="tw:flex tw:flex-wrap tw:items-center tw:gap-1">${buttons}</div>`

// Opens the first tooltip as the pointer does, so the preview and the accessibility check show it open.
// Keyboard focus can't: the preview frame is not the focused window when the story loads.
const openFirstTooltip = async ({ canvasElement }) => {
  await userEvent.hover(canvasElement.querySelector('button, a'))
  await waitFor(() => expect(canvasElement.querySelector('[role="tooltip"]').matches(':popover-open')).toBe(true))
}

const HOVER_OR_TAB = 'Hover each one, or Tab to it, to see its tooltip.'

// 'Invisible · in rows and headers' → 'Invisible'
const shortName = label => label.split(' · ')[0]
const everyVariant = build => examples(...VARIANTS.map(([variant, label]) => example(shortName(label), build(variant))))

const variants = () => examples(...VARIANTS.map(([variant, label]) => example(label, pause({ variant }))))

const sizes = () => column(...SIZES.map(([size, label]) => example(label,
  row(VARIANTS.map(([variant]) => pause({ variant, size }))))))

const rowActions = () => examples(...ROW_ACTIONS.map(([label, name]) => example(label,
  roomBelow(iconButton(label, name, { variant: 'invisible', size: 'small' })))))

const states = () => examples(
  example('Loading', pause({ loading: true, values: { loadingAnnouncement: PAUSING } })),
  example('Loading · invisible', pause({ variant: 'invisible', loading: true, values: { loadingAnnouncement: PAUSING } })),
  example('Inactive', pause({ inactive: true })),
  example('Inactive · invisible', pause({ variant: 'invisible', inactive: true })))

export const Overview = {
  render: () => showcase(section({
    title: 'IconButton',
    description: 'A square button with one icon and no visible text, in every variant and size of Button. Its ' +
      'label names it for screen readers and shows in a tooltip on hover and keyboard focus. The first row action ' +
      'shows its tooltip open.'
  }, appearances(() => html`
    ${group('Row actions', rowActions())}
    ${group('Variants', variants())}
    ${group('Sizes', sizes())}
    ${group('States', states())}`))),
  play: openFirstTooltip
}

// A link needs an href, so the playground gives it one when the tag switches to `a`.
const playgroundStory = playground(IconButtonController, {
  args: { label: 'Pause', slots: { icon: { values: { name: 'pause' } } } }
})
export const Playground = {
  ...playgroundStory,
  render: args => playgroundStory.render(args.tag === 'a' ? { ...args, attributes: { href: DOCUMENTS_URL } } : args)
}

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'The same four as Button. Invisible is the common one: every list row and header has a few, ' +
      'side by side.'
  }, appearances(variants)))
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Button\'s heights, as a square: small (30px) in rows and headers, medium (38px, the default), ' +
      'large (44px), and extra small (24px) for a token\'s remove button. None is below the 24px target size.'
  }, sizes()))
}

export const RowActions = {
  render: () => showcase(section({
    title: 'Row actions',
    description: 'The actions of the screens\' list rows and headers: invisible and small, each named by a verb. ' +
      HOVER_OR_TAB
  }, rowActions())),
  play: openFirstTooltip
}

export const WithADescriptionTooltip = {
  render: () => showcase(section({
    title: 'With a description tooltip',
    description: 'When the action needs more words, the tooltip shows a description and the label stays the ' +
      'name. ' + HOVER_OR_TAB
  }, examples(
    example('Label · the default', roomForTwoLines(iconButton('Try again', 'retry', { variant: 'invisible', size: 'small' }))),
    example('Description', roomForTwoLines(iconButton('Try again', 'retry', {
      variant: 'invisible',
      size: 'small',
      slots: { tooltip: 'Starts a new attempt from the beginning' }
    })))))),
  play: openFirstTooltip
}

export const TooltipDirection = {
  render: () => showcase(section({
    title: 'Tooltip direction',
    description: 'The tooltip opens below by default; another direction keeps it clear of what is next to the ' +
      'button. It flips when there is no room. ' + HOVER_OR_TAB
  }, examples(...DIRECTIONS.map(([direction, label]) => example(label, roomAround(pause({ values: { tooltipDirection: direction } })))))))
}

export const OpensAMenu = {
  render: () => showcase(section({
    title: 'Opens a menu',
    description: 'More actions opens a row\'s menu. The caller says so to screen readers with aria-haspopup and ' +
      'aria-expanded.'
  }, examples(example('More actions · menu closed', roomBelow(iconButton('More actions', 'more', {
    variant: 'invisible',
    size: 'small',
    aria: { haspopup: 'menu', expanded: false }
  }))))))
}

export const Loading = {
  render: () => showcase(section({
    title: 'Loading',
    description: 'The spinner replaces the icon and the name stays. It stays focusable and ignores presses; ' +
      'screen readers hear the caller\'s announcement when loading starts.'
  }, appearances(() => everyVariant(variant => pause({ variant, loading: true, values: { loadingAnnouncement: PAUSING } })))))
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'Unavailable for now: the same look for every variant, no shadow, and no press. aria-disabled, ' +
      'never disabled, so keyboard users still reach it, and its tooltip.'
  }, appearances(() => everyVariant(variant => pause({ variant, inactive: true })))))
}

export const AsALink = {
  render: () => showcase(section({
    title: 'As a link',
    description: 'When it goes somewhere, it is a real link: screen readers say "link", and it opens in a new tab ' +
      'or copies like any link. It can\'t be inactive or loading.'
  }, appearances(() => everyVariant(variant => iconButton('Open in Documents', 'external', {
    tag: 'a',
    variant,
    attributes: { href: DOCUMENTS_URL }
  })))))
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Keyboard focus thickens the edge and opens the tooltip. The first one is focused with Tab; ' +
      'press Tab to move through the rest.'
  }, appearances(() => examples(...VARIANTS.map(([variant, label]) => example(label, roomBelow(pause({ variant })))))))),
  // Asserts focus, not the open tooltip: it opens on :focus-visible, which the browser sets only while the
  // preview frame's window has focus.
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(canvasElement.querySelector('button')))
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant, size and state on a dark page. Colours are theme tokens, so the button follows ' +
      'the appearance. The first row action shows its tooltip open.'
  }, group('Row actions', rowActions()), group('Variants', variants()), group('Sizes', sizes()), group('States', states()))),
  play: openFirstTooltip
}
