import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { ButtonController } from './button_controller.js'

export default { title: 'Common/Button', parameters: { layout: 'fullscreen' } }

const VARIANTS = [
  ['default', 'Default'],
  ['primary', 'Primary · one per view'],
  ['danger', 'Danger · destructive, always confirmed'],
  ['invisible', 'Invisible · in rows and toolbars']
]
const SIZES = [['small', 'Small · 30px'], ['medium', 'Medium · 38px'], ['large', 'Large · 44px']]
const SOURCE_URL = 'https://example.com/attention-is-all-you-need.pdf'
const SENDING = 'Sending to your reMarkable'

const icon = name => ({ values: { name } })
const download = (args = {}) => ButtonController.render({ ...args, slots: { default: 'Download', leadingVisual: icon('download'), ...args.slots } })
// A box as narrow as the popup's content, so a block button shows what it fills.
const popupWidth = content => html`<div class="tw:w-80 tw:max-w-full">${content}</div>`
// Room for a tooltip to open into, so it never covers an example's caption.
const roomBelow = content => html`<div class="tw:pb-8">${content}</div>`

// Opens the first tooltip as the pointer does, so the preview and the accessibility check show it open.
const openFirstTooltip = async ({ canvasElement }) => {
  await userEvent.hover(canvasElement.querySelector('button'))
  await waitFor(() => expect(canvasElement.querySelector('[role="tooltip"]').matches(':popover-open')).toBe(true))
}

// 'Primary · one per view' → 'Primary'
const shortName = label => label.split(' · ')[0]
const everyVariant = build => examples(...VARIANTS.map(([variant, label]) => example(shortName(label), build(variant))))

const variants = () => examples(...VARIANTS.map(([variant, label]) => example(label, download({ variant }))))

const sizes = () => column(...SIZES.map(([size, label]) => example(label,
  html`<div class="tw:flex tw:flex-wrap tw:items-center tw:gap-3">${VARIANTS.map(([variant]) => download({ variant, size }))}</div>`)))

const visuals = () => examples(
  example('Leading visual', download()),
  example('Trailing visual', ButtonController.render({ slots: { default: 'Open the source link', trailingVisual: icon('external') } })),
  example('Count', ButtonController.render({ values: { count: 3 }, slots: { default: 'Filter', leadingVisual: icon('filter') } })),
  example('Count on primary · inverse', ButtonController.render({ variant: 'primary', values: { count: 3 }, slots: { default: 'Filter', leadingVisual: icon('filter') } })),
  example('Trailing action · opens a menu', filterMenu()))

const states = () => examples(
  example('Loading · primary', download({ variant: 'primary', loading: true, values: { loadingAnnouncement: SENDING } })),
  example('Loading · default', download({ loading: true, values: { loadingAnnouncement: SENDING } })),
  ...VARIANTS.map(([variant, label]) => example(`Inactive · ${shortName(label).toLowerCase()}`, download({ variant, inactive: true }))))

const filterMenu = (args = {}) => ButtonController.render({
  values: { count: 3 },
  trailingAction: true,
  aria: { haspopup: 'menu', expanded: false },
  ...args,
  slots: { default: 'Filter', leadingVisual: icon('filter') }
})

const folderPicker = () => ButtonController.render({
  block: true,
  alignContent: 'start',
  trailingAction: true,
  aria: { haspopup: 'menu', expanded: false },
  slots: { default: 'Papers / 2026', leadingVisual: icon('folder') }
})

export const Overview = {
  render: () => showcase(section({
    title: 'Button',
    description: 'Starts an action, or goes somewhere when it is a link. Four variants in three sizes, with an icon ' +
      'before or after the label, a count, the chevron of a menu, and loading and inactive states.'
  }, appearances(() => html`
    ${group('Variants', variants())}
    ${group('Sizes', sizes())}
    ${group('Visuals, count and trailing action', visuals())}
    ${group('States', states())}`)))
}

// A link needs an href, so the playground gives it one when the tag switches to `a`.
const playgroundStory = playground(ButtonController, {
  args: { slots: { default: 'Download', leadingVisual: icon('download') } }
})
export const Playground = {
  ...playgroundStory,
  render: args => playgroundStory.render(args.tag === 'a' ? { ...args, attributes: { href: SOURCE_URL } } : args)
}

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'Default for most actions. Primary for the one main action of a view. Danger only for destructive ' +
      'actions, which always ask for confirmation. Invisible where many buttons sit together, such as a row\'s actions.'
  }, appearances(variants)))
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (30px) in rows and toolbars, medium (38px, the default) in forms, large (44px) for the main ' +
      'action of the popup. Every size is at least as wide as it is tall, so it meets the 24px target size.'
  }, sizes(), group('One letter', examples(...SIZES.map(([size, label]) => example(label, ButtonController.render({ size, slots: { default: 'A' } })))))))
}

export const LeadingVisual = {
  render: () => showcase(section({
    title: 'Leading visual',
    description: 'An icon before the label says what the action does at a glance. Only icons from the set; ' +
      'screen readers skip them, so the label stays the name.'
  }, examples(
    example('Download', download()),
    example('New folder · small', ButtonController.render({ size: 'small', slots: { default: 'New folder', leadingVisual: icon('plus') } })),
    example('Delete · danger', ButtonController.render({ variant: 'danger', slots: { default: 'Delete', leadingVisual: icon('trash') } })))))
}

export const TrailingVisualAndCount = {
  render: () => showcase(section({
    title: 'Trailing visual and count',
    description: 'An icon after the label says where it leads (a link out). A count after the label shows how many ' +
      'things the action covers; it is inverse on a primary button and shows 99+ above 99.'
  }, appearances(() => examples(
    example('Trailing visual · external', ButtonController.render({ slots: { default: 'Open the source link', trailingVisual: icon('external') } })),
    example('Count', ButtonController.render({ values: { count: 3 }, slots: { default: 'Filter', leadingVisual: icon('filter') } })),
    example('Count on primary', ButtonController.render({ variant: 'primary', values: { count: 12 }, slots: { default: 'Download all' } })),
    example('Count above 99', ButtonController.render({ values: { count: 120 }, slots: { default: 'Retry all' } }))))))
}

export const TrailingAction = {
  render: () => showcase(section({
    title: 'Trailing action',
    description: 'The chevron says the button opens a menu or a picker, set off by a line. The caller says so to ' +
      'screen readers with aria-haspopup and aria-expanded.'
  }, examples(
    example('Menu', filterMenu()),
    example('Menu · small, invisible', filterMenu({ size: 'small', variant: 'invisible' })),
    example('Picker · block, aligned to the start', popupWidth(folderPicker())))))
}

export const WithATooltip = {
  render: () => showcase(section({
    title: 'With a tooltip',
    description: 'A short description on hover and keyboard focus, never the button\'s name: the label is. ' +
      'Hover each one, or Tab to it, to see its tooltip.'
  }, examples(
    example('Description', roomBelow(ButtonController.render({ slots: { default: 'Raise the limit', leadingVisual: icon('plus'), tooltip: 'Up to 100 MB' } }))),
    example('On a primary button', roomBelow(download({ variant: 'primary', slots: { tooltip: 'Sends it to your reMarkable' } })))))),
  play: openFirstTooltip
}

export const Block = {
  render: () => showcase(section({
    title: 'Block',
    description: 'Fills its container, as the popup\'s main action does. Content is centred, or starts at the left ' +
      'for a picker.'
  }, column(
    example('Primary, large, block', popupWidth(download({ variant: 'primary', size: 'large', block: true }))),
    example('Default, block', popupWidth(ButtonController.render({ block: true, slots: { default: 'Choose a folder' } }))),
    example('Aligned to the start', popupWidth(folderPicker())))))
}

export const AsALink = {
  render: () => showcase(section({
    title: 'As a link',
    description: 'A button does something, a link goes somewhere. With tag a it is a real link: screen readers say ' +
      '"link", and it opens in a new tab or copies like any link. It can\'t be inactive or loading.'
  }, appearances(() => everyVariant(variant => ButtonController.render({
    tag: 'a',
    variant,
    attributes: { href: SOURCE_URL },
    slots: { default: 'Open the source link', trailingVisual: icon('external') }
  })))))
}

export const Loading = {
  render: () => showcase(section({
    title: 'Loading',
    description: 'The spinner replaces the leading visual and the label stays. It stays focusable and ignores presses; ' +
      'screen readers hear the caller\'s announcement when loading starts.'
  }, appearances(() => everyVariant(variant => download({ variant, loading: true, values: { loadingAnnouncement: SENDING } })))))
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'Unavailable for now: the same look for every variant, no shadow, and no press. aria-disabled, never ' +
      'disabled, so keyboard users still reach it and hear why.'
  }, appearances(() => everyVariant(variant => download({ variant, inactive: true })))))
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Keyboard focus thickens the edge to 2px; filled buttons add an inner line in their text colour. ' +
      'The first one is focused with Tab; press Tab to move through the rest.'
  }, appearances(variants))),
  // Asserts focus, not :focus-visible, which the browser sets only while the preview frame's window has focus.
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(canvasElement.querySelector('button')))
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant, size and state on a dark page. Colours are theme tokens, so the button follows the appearance.'
  }, group('Variants', variants()), group('Sizes', sizes()), group('Visuals, count and trailing action', visuals()), group('States', states())))
}
