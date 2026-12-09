import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { html } from '../../../lib/ui_framework/index.js'
import { AvatarComponent } from '../../../lib/ui_framework/components/avatar_component.js'
import { CloudStatusIndicatorComponent } from './cloud_status_indicator_component.js'
import { NavRailComponent } from './nav_rail_component.js'

export default { title: 'Layout/CloudStatusIndicator', parameters: { layout: 'fullscreen' } }

// Each state with the words a view would pass as its label.
const STATES = [
  ['connected', 'Connected', 'reMarkable cloud: connected'],
  ['checking', 'Checking', 'reMarkable cloud: checking'],
  ['notConnected', 'Not connected', 'reMarkable cloud: not connected'],
  ['noAccess', 'No access', 'reMarkable cloud: no access']
]
const NAME = 'Alberto Hernandez'
const PLACEMENTS = [['rail', 'Rail · 56 × 56'], ['topBar', 'Top bar · 40 × 40']]

const indicator = (state, label, args = {}) => CloudStatusIndicatorComponent.render({ ...args, values: { state, label } })

// The rail and the top bar are surfaces; the dot's halo is drawn in that colour. In the rail it takes the rail's
// width inside its border.
const SURFACE_WIDTH_BY_PLACEMENT = { rail: 'tw:w-14 tw:box-content', topBar: 'tw:w-fit' }
const onSurface = (content, placement = 'rail') =>
  html`<div class="${SURFACE_WIDTH_BY_PLACEMENT[placement]} tw:border tw:border-line tw:bg-surface">${content}</div>`

// Room for a tooltip to open into, so it never covers an example's caption.
const roomRight = content => html`<div class="tw:pr-56">${content}</div>`

// Large enough to compare the shapes side by side.
const enlarged = content => html`<div class="tw:flex tw:size-40 tw:items-center tw:justify-center"><div class="tw:scale-300">${content}</div></div>`

// What forced colours leave: one text colour for everything. The halo stays, in the background's colour.
const withoutColour = content => html`<div class="tw:**:text-ink!">${content}</div>`

const everyState = (args = {}) => examples(...STATES.map(([state, name, label]) => example(name, onSurface(indicator(state, label, args), args.placement))))

const enlargedStates = () => examples(...STATES.map(([state, name, label]) => example(name, enlarged(onSurface(indicator(state, label))))))

const placements = () => column(...PLACEMENTS.map(([placement, name]) => group(name, everyState({ placement }))))

// Opens the first top bar tooltip as the pointer does, so the preview and the accessibility check show it open.
// Below the top bar, it has room; to the right of a rail, it would cover the next one.
const openFirstTopBarTooltip = async ({ canvasElement }) => {
  const button = canvasElement.querySelector('[data-placement="topBar"] button')
  await userEvent.hover(button)
  await waitFor(() => expect(button.querySelector('[role="tooltip"]').matches(':popover-open')).toBe(true))
}

export const Overview = {
  render: () => showcase(section({
    title: 'CloudStatusIndicator',
    description: 'The tablet icon with a dot that says whether the reMarkable cloud answers. Each state has its ' +
      'own colour and shape, so it is never told by colour alone; while checking, a small spinner turns where ' +
      'the dot goes. The tooltip says the state in words. Pressing it checks the connection again.'
  }, appearances(placements)))
}

export const Playground = playground(CloudStatusIndicatorComponent, {
  args: { label: 'reMarkable cloud: connected' },
  frame: (component, args) => roomRight(onSurface(component, args.placement))
})

export const States = {
  render: () => showcase(
    section({
      title: 'States',
      description: 'Connected is a filled square, not connected a triangle, and no access a square cut by a ' +
        'diagonal. While checking, a small spinner turns where the dot goes, and the tablet stays. Shown at ' +
        'three times their size.'
    }, appearances(enlargedStates)),
    section({
      title: 'Without colour',
      description: 'Close to how forced colours draw them: one colour, so the shape is all that tells the ' +
        'states apart. At their real size, then three times larger.'
    }, withoutColour(column(everyState(), enlargedStates()))))
}

const rail = (state, name, label) => NavRailComponent.render({
  classes: 'tw:h-[420px] tw:border tw:border-line',
  values: { label: `Rail · ${name}`, profileLabel: 'Profile and preferences' },
  slots: {
    avatar: { values: { name: NAME } },
    items: [['New download', 'plus'], ['Downloads', 'list'], ['Documents', 'file']]
      .map(([itemLabel, icon]) => ({ values: { label: itemLabel, icon }, attributes: { href: `#${icon}` } })),
    cloudStatus: { values: { state, label } }
  }
})

// TopBar is not on main yet (#211): plain markup stands in for it here.
const topBar = (state, name, label) => html`
  <nav aria-label="Top bar · ${name}" class="tw:flex tw:h-14 tw:items-center tw:gap-3 tw:border tw:border-line tw:bg-surface tw:px-4">
    <span class="tw:font-content tw:text-lg tw:font-semibold">YoLeo</span>
    <span class="tw:ml-auto"></span>
    ${indicator(state, label, { placement: 'topBar' })}
    ${AvatarComponent.render({ values: { name: NAME } })}
  </nav>`

export const Placements = {
  render: () => showcase(
    section({
      title: 'In the rail',
      description: 'At the bottom of the 56px rail of the popup and side panel, with its tooltip to the right.'
    }, appearances(appearance => examples(...STATES.map(([state, name, label]) => example(name, rail(state, `${name}, ${appearance}`, label)))))),
    section({
      title: 'In the top bar',
      description: 'Before the avatar in the Manager\'s top bar, 40px square, with its tooltip below. The ' +
        'first one shows its tooltip open.'
    }, appearances(appearance => column(...STATES.map(([state, name, label]) => example(name, html`<div class="tw:pb-10">${topBar(state, `${name}, ${appearance}`, label)}</div>`)))))),
  play: openFirstTopBarTooltip
}
