import { playground } from '../../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { html } from '../../../lib/ui_framework/index.js'
import { NavRailComponent } from './nav_rail_component.js'

export default { title: 'Layout/NavRail', parameters: { layout: 'fullscreen' } }

// The five sections, as the boards draw them: their names, icons and links.
const SECTIONS = [
  ['newDownload', 'New download', 'plus'],
  ['downloads', 'Downloads', 'list'],
  ['documents', 'Documents', 'file'],
  ['notices', 'Notices', 'bell'],
  ['configurations', 'Configurations', 'sliders']
]

// Each cloud state with the words a view would pass as its label.
const CLOUD_STATES = [
  ['connected', 'Connected', 'reMarkable cloud: connected'],
  ['checking', 'Checking', 'reMarkable cloud: checking'],
  ['notConnected', 'Not connected', 'reMarkable cloud: not connected'],
  ['noAccess', 'No access', 'reMarkable cloud: no access']
]

// What is waiting in Downloads and Notices: Dp01 draws 4 on each.
const COUNTS = [['None', 0], ['4', 4], ['99+', 120]]

/**
 * The rail's options, as a view passes them.
 *
 * @param {object} options
 * @param {string} options.name names the `<nav>`, so the rails on one page stay apart
 * @param {string} [options.current] the current section's key
 * @param {number} [options.count] what waits in Downloads and Notices
 * @param {string} [options.cloudState] one of CLOUD_STATES' keys
 * @param {'a' | 'button'} [options.tag] the items' tag: links, or buttons for a view that switches sections with a press
 */
const railOptions = ({ name, current = 'downloads', count = 4, cloudState = 'connected', tag = 'a' }) => ({
  values: { label: name, profileLabel: 'Profile and preferences' },
  slots: {
    avatar: { values: { name: 'Alberto Hernandez' } },
    items: SECTIONS.map(([key, label, icon]) => ({
      tag,
      current: key === current,
      values: { label, icon, count: ['downloads', 'notices'].includes(key) ? count : 0 },
      attributes: tag === 'a' ? { href: `#${key}` } : {}
    })),
    cloudStatus: { values: { state: cloudState, label: CLOUD_STATES.find(([state]) => state === cloudState)[2] } }
  }
})

const rail = options => NavRailComponent.render(railOptions(options))

/**
 * The rail on the left of a surface of the given height, as PopupFrame and
 * SidePanelFrame will place it, with the section's page to its right.
 *
 * @param {unknown} content the rail
 * @param {string} [size] complete Tailwind height and width classes
 */
const surface = (content, size = 'tw:h-[600px] tw:w-40') => html`
  <div class="tw:flex ${size} tw:border tw:border-edge tw:bg-page">${content}</div>`

// Shorter and narrower than a surface, so several rails fit side by side.
const shortSurface = content => surface(content, 'tw:h-[480px] tw:w-20')

export const Overview = {
  render: () => showcase(
    section({
      title: 'NavRail',
      description: 'The 56px navigation on the left of the popup and the side panel: the avatar, which opens the ' +
        'profile, a short rule, the five sections named by their tooltips, with the current one marked and counters on ' +
        'Downloads and Notices, and the cloud status at the bottom.'
    },
    group('Popup · 600px', appearances(appearance => surface(rail({ name: `YoLeo · popup, ${appearance}` })))),
    group('Side panel · 900px', appearances(appearance => surface(rail({ name: `YoLeo · side panel, ${appearance}` }), 'tw:h-[900px] tw:w-40'))))
  )
}

const PLAYGROUND = railOptions({ name: 'YoLeo' })

export const Playground = playground(NavRailComponent, {
  args: { ...PLAYGROUND.values, slots: PLAYGROUND.slots },
  frame: component => surface(component)
})

export const CurrentArea = {
  name: 'Current section',
  render: () => showcase(
    section({
      title: 'Current section',
      description: 'The section shown is filled, marked with a 4px ink bar on its left, and is the page for screen readers.'
    }, appearances(appearance => examples(...SECTIONS.map(([key, label]) => example(label,
      shortSurface(rail({ name: `YoLeo · ${label} current, ${appearance}`, current: key, count: 0 }))))))),
    section({
      title: 'As buttons',
      description: 'For a view that switches sections with a press rather than a link: the same squares, focus ring and current look.'
    }, appearances(appearance => examples(
      example('Links', shortSurface(rail({ name: `YoLeo · links, ${appearance}` }))),
      example('Buttons', shortSurface(rail({ name: `YoLeo · buttons, ${appearance}`, tag: 'button' })))))))
}

export const Counters = {
  render: () => showcase(section({
    title: 'Counters',
    description: 'What waits in Downloads and Notices, in a small counter on the icon\'s corner, said with the ' +
      'section\'s name. None shows at 0; above 99 it shows 99+.'
  }, appearances(appearance => examples(...COUNTS.map(([label, count]) => example(label,
    shortSurface(rail({ name: `YoLeo · ${label} waiting, ${appearance}`, count }))))))))
}

export const Surfaces = {
  render: () => showcase(section({
    title: 'Cloud status',
    description: 'The cloud status at the bottom of the rail, in each of its four states, its tooltip to the right.'
  }, appearances(appearance => examples(...CLOUD_STATES.map(([cloudState, label]) => example(label,
    shortSurface(rail({ name: `YoLeo · ${label}, ${appearance}`, cloudState }))))))))
}
