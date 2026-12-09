import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { IconController } from './icon_controller.js'
import { TooltipController } from './tooltip_controller.js'

export default { title: 'Common/Tooltip', parameters: { layout: 'fullscreen' } }

// Plain buttons stand in for Button (#37) and IconButton (#40), which aren't on main yet;
// a tooltip works on any focusable element.
const BUTTON = 'tw:h-9 tw:px-3 tw:border tw:border-edge tw:bg-surface tw:text-ink tw:font-ui tw:text-sm'
const ICON_BUTTON = 'tw:inline-flex tw:size-9 tw:items-center tw:justify-center tw:border tw:border-edge tw:bg-surface tw:text-ink'
const button = text => html`<button type="button" class=${BUTTON}>${text}</button>`
const plus = () => IconController.render({ values: { name: 'plus' } })
const iconButton = () => html`<button type="button" class=${ICON_BUTTON}>${plus()}</button>`

// Room for the bubble to open into, so it never covers an example's caption or its neighbour.
const roomBelow = content => html`<div class="tw:pb-8">${content}</div>`
const roomForTwoLines = content => html`<div class="tw:pb-14">${content}</div>`
const roomAround = content => html`<div class="tw:px-24 tw:py-8">${content}</div>`

/**
 * A host as a component's `tooltip` slot renders it (Button #37, IconButton #40): the Tooltip inside, with no
 * trigger slot, and the host's ARIA pointing at its bubble, `<id>-bubble`.
 *
 * @param {unknown} tooltip what Tooltip.render() returns
 * @param {{ id: string, type?: string }} options the Tooltip's id and type
 */
const host = (tooltip, { id, type }) => type === 'label'
  ? html`<button type="button" class=${ICON_BUTTON} aria-labelledby=${`${id}-bubble`}>${plus()}${tooltip}</button>`
  : html`<button type="button" class=${BUTTON} aria-describedby=${`${id}-bubble`}>Download${tooltip}</button>`

// Opens the first tooltip as the pointer does, so the preview and the accessibility check show it open.
// Keyboard focus can't: the preview frame is not the focused window when the story loads.
const openFirstTooltip = async ({ canvasElement }) => {
  await userEvent.hover(canvasElement.querySelector('button, a'))
  await waitFor(() => expect(canvasElement.querySelector('[role="tooltip"]').matches(':popover-open')).toBe(true))
}

const HOVER_OR_TAB = 'Hover each one, or Tab to it, to see its tooltip.'

const types = () => examples(
  example('Label · names an icon-only button', roomBelow(
    TooltipController.render({ values: { type: 'label' }, slots: { trigger: iconButton(), default: 'New folder' } }))),
  example('Description · adds to a visible name', roomBelow(
    TooltipController.render({ slots: { trigger: button('Download'), default: 'Up to 100 MB' } }))))

const LONG_TITLE = 'Annual report 2025: board summary and outlook'

// Ids take a suffix, since Overview shows a panel per appearance on the same page.
const triggers = idSuffix => examples(
  example('A link', roomBelow(TooltipController.render({
    slots: {
      trigger: html`<a href="https://example.com/privacy" target="_blank" class="tw:text-ink tw:underline">Privacy policy</a>`,
      default: 'Opens in a new tab'
    }
  }))),
  example('Inside a component · its tooltip slot', roomBelow(host(
    TooltipController.render({ id: `host-tooltip-${idSuffix}`, slots: { default: 'Up to 100 MB' } }),
    { id: `host-tooltip-${idSuffix}` }))),
  example('Cut text, nothing focusable around it · hover only', roomForTwoLines(TooltipController.render({
    values: { delay: 'medium' },
    slots: { trigger: html`<span class="tw:block tw:w-40 tw:truncate tw:text-sm">${LONG_TITLE}</span>`, default: LONG_TITLE }
  }))))

export const Overview = {
  render: () => showcase(
    section({
      title: 'Tooltip',
      description: 'A short line of text next to a button or link, on hover and on keyboard focus. ' +
        `It names an icon-only button, or adds a description to a named one. Escape closes it. ${HOVER_OR_TAB}`
    }, appearances(appearance => html`
      ${group('Types', types())}
      ${group('Triggers', triggers(appearance))}`))),
  play: openFirstTooltip
}

/**
 * The tooltip as a component's `tooltip` slot renders it, inside its host. A label tooltip names an icon-only
 * host, so give it the button's name ("New folder") when switching to it; a description adds to a named one.
 */
export const Playground = playground(TooltipController, {
  args: { id: 'playground-tooltip', slots: { default: 'Up to 100 MB' } },
  frame: host
})

export const Types = {
  render: () => showcase(section({
    title: 'Types',
    description: 'Label when the tooltip is the control\'s name (icon-only buttons); description when it adds to ' +
      `a name the control already shows. ${HOVER_OR_TAB}`
  }, types())),
  play: openFirstTooltip
}

export const Triggers = {
  render: () => showcase(section({
    title: 'Triggers',
    description: 'A button or a link in its trigger slot, or the component whose tooltip slot renders it. On text, ' +
      'the keyboard focus of its closest button, link or tree item opens it too (a Tree\'s cut names); with none ' +
      'around it, only hover does, to repeat text already in the page (a list row\'s cut title). Hover each one, or Tab to ' +
      'the ones that take focus, to see its tooltip.'
  }, triggers('story'))),
  play: openFirstTooltip
}

const DIRECTIONS = [
  ['s', 'below'], ['n', 'above'], ['e', 'to the right'], ['w', 'to the left'],
  ['ne', 'above, from the left edge'], ['nw', 'above, from the right edge'],
  ['se', 'below, from the left edge'], ['sw', 'below, from the right edge']
]

export const Directions = {
  render: () => showcase(section({
    title: 'Directions',
    description: 'Where it opens, 4px from the trigger. Without room in the window, it flips to the opposite side, ' +
      `then shifts inside. ${HOVER_OR_TAB}`
  }, examples(...DIRECTIONS.map(([direction, where]) => example(
    `${direction} · ${where}`,
    roomAround(TooltipController.render({ values: { direction }, slots: { trigger: button(direction), default: 'Up to 100 MB' } }))))))),
  play: openFirstTooltip
}

export const Delays = {
  render: () => showcase(section({
    title: 'Delays',
    description: 'The time between the pointer reaching the trigger and the tooltip showing. Keyboard focus shows it at once.'
  }, examples(
    example('Short · 50 ms (default)', roomBelow(TooltipController.render({ slots: { trigger: button('Short'), default: 'Shown after 50 ms' } }))),
    example('Medium · 400 ms', roomBelow(TooltipController.render({ values: { delay: 'medium' }, slots: { trigger: button('Medium'), default: 'Shown after 400 ms' } }))),
    example('Long · 1200 ms', roomBelow(TooltipController.render({ values: { delay: 'long' }, slots: { trigger: button('Long'), default: 'Shown after 1200 ms' } }))))))
}

export const LongText = {
  render: () => showcase(section({
    title: 'Long text',
    description: 'One line is the norm; longer text wraps at 240px.'
  }, examples(example('Wraps at 240px', html`<div class="tw:pb-16">${TooltipController.render({
    slots: {
      trigger: button('Download folder'),
      default: 'Each document in the folder is sent to your reMarkable, up to 100 MB in all; larger ones are skipped.'
    }
  })}</div>`)))),
  play: openFirstTooltip
}

export const InsideAClippingContainer = {
  render: () => showcase(section({
    title: 'Inside a clipping container',
    description: 'It opens in the top layer, so a box that hides its overflow (a 480px popup, a scrolling list) never clips it.'
  }, examples(example('In a 48px box with overflow hidden', roomBelow(html`<div class="tw:h-12 tw:overflow-hidden tw:p-1 tw:border tw:border-line">
    ${TooltipController.render({ slots: { trigger: button('Download'), default: 'Up to 100 MB' } })}
  </div>`))))),
  play: openFirstTooltip
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every type and trigger on a dark page: paper fill and ink text, from the theme tokens. ' + HOVER_OR_TAB
  }, group('Types', types()), group('Triggers', triggers('dark')))),
  play: openFirstTooltip
}
