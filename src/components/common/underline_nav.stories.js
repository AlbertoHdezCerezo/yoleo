import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { BlankslateController } from './blankslate_controller.js'
import { CardController } from './card_controller.js'
import { UnderlineNavController } from './underline_nav_controller.js'

export default { title: 'Common/UnderlineNav', parameters: { layout: 'fullscreen' } }

const tab = (label, count) => ({ slots: { default: label, ...(count !== undefined && { counter: { values: { count } } }) } })
const panel = content => ({ slots: { default: content } })
const note = text => html`<p class="tw:m-0 tw:font-ui tw:text-sm tw:text-ink-muted">${text}</p>`

const ATTEMPTS = [tab('Attempts', 3)]
const ATTEMPTS_PANEL = [panel(note('The three attempts, newest first.'))]
const SEVERAL = [tab('Attempts', 3), tab('Details'), tab('Notes', 0)]
const SEVERAL_PANELS = [
  panel(note('The three attempts, newest first.')),
  panel(note('What YoLeo keeps about the document.')),
  panel(note('No notes yet.'))
]

/**
 * A nav in a box narrow enough for the light and dark panels side by side. Ids take a suffix, since a page shows the same nav more than once.
 *
 * @param {{ id: string, tabs: object[], panels: object[], selected?: number }} options
 * @returns {import('lit-html').TemplateResult}
 */
const nav = ({ id, tabs, panels, selected = 0 }) => html`
  <div class="tw:w-90 tw:max-w-[calc(100vw-6rem)]">
    ${UnderlineNavController.render({ id, values: { label: 'Download', selected }, slots: { tabs, panels } })}
  </div>`

const oneTab = suffix => nav({ id: `one-tab-${suffix}`, tabs: ATTEMPTS, panels: ATTEMPTS_PANEL })
const severalTabs = (suffix, selected = 0) =>
  nav({ id: `several-tabs-${selected}-${suffix}`, tabs: SEVERAL, panels: SEVERAL_PANELS, selected })

// A plain Card stands in for DownloadAttempt, the attempt card, which is not on main yet.
const attempt = (number, outcome) => CardController.render({
  tag: 'article',
  slots: { heading: `Attempt ${number}`, default: note(outcome) }
})

const attemptCards = html`
  <div class="tw:flex tw:flex-col tw:gap-6">
    ${attempt(3, 'On your reMarkable · Today, 11:02 · 14 s')}
    ${attempt(2, 'Failed · Today, 10:48 · 21 s')}
    ${attempt(1, 'Failed · Today, 10:31 · 4 s')}
  </div>`

const noAttempts = BlankslateController.render({
  border: true,
  values: { headingTag: 'h3' },
  slots: {
    visual: { values: { name: 'clock' } },
    heading: 'No attempts yet',
    description: 'It is waiting for its turn: 2 downloads are ahead of it. The first attempt and its steps show up here when it starts.'
  }
})

const withAttempts = suffix => nav({ id: `with-attempts-${suffix}`, tabs: ATTEMPTS, panels: [panel(attemptCards)] })
const queued = suffix => nav({ id: `queued-${suffix}`, tabs: [tab('Attempts', 0)], panels: [panel(noAttempts)] })

const PRESS_ME = 'Press a tab, or use Left, Right, Home and End, to show its panel.'

export const Overview = {
  render: () => showcase(section({
    title: 'UnderlineNav',
    description: 'Underline tabs, each with an optional count, over the panel of the selected one. The selected tab ' +
      `draws an ink underline and is semibold; the others are muted. ${PRESS_ME}`
  }, appearances(appearance => html`
    ${group('One tab · the download pane today', column(example('Attempts, with its count', oneTab(appearance))))}
    ${group('Several tabs', column(example('Attempts, Details and Notes', severalTabs(appearance))))}
    ${group('In use', column(example('A download with three attempts', withAttempts(appearance))))}`)))
}

export const Playground = playground(UnderlineNavController, {
  args: { label: 'Download', id: 'playground', slots: { tabs: SEVERAL, panels: SEVERAL_PANELS } },
  argTypes: { selected: { control: 'inline-radio', options: [0, 1, 2] } },
  frame: component => html`<div class="tw:w-140 tw:max-w-[calc(100vw-6rem)]">${component}</div>`
})

export const States = {
  render: () => showcase(
    section({
      title: 'Selected tab',
      description: `The tab it starts on, by position: the first by default. ${PRESS_ME}`
    }, appearances(appearance => column(
      example('First selected · the default', severalTabs(appearance, 0)),
      example('Second selected', severalTabs(appearance, 1)),
      example('Last selected', severalTabs(appearance, 2))))),
    section({
      title: 'Counts',
      description: 'A Counter after the label, when the tab counts something. A count of 0 still shows.'
    }, appearances(appearance => column(
      example('With a count, without one, and a count of 0', severalTabs(`counts-${appearance}`))))))
}

export const InUse = {
  name: 'In use',
  render: () => showcase(section({
    title: 'In the download pane',
    description: 'Under the document heading, the Attempts tab holds one card per attempt, newest first. ' +
      'A queued download has no attempts yet: the count is 0 and the panel says how many downloads are ahead.'
  }, appearances(appearance => column(
    example('Three attempts', withAttempts(appearance)),
    example('Queued, no attempts yet', queued(appearance))))))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab reaches the selected tab, then the panel. Left and Right move to the previous and next tab, ' +
      'wrapping round, and Home and End to the first and last; moving selects. Screen readers say ' +
      '"Details, tab, selected, 2 of 3".'
  }, column(example('Tab, then the arrow keys', severalTabs('keyboard'))))),
  play: async ({ canvasElement }) => {
    const [attempts, details, notes] = canvasElement.querySelectorAll('[role="tab"]')
    const panels = canvasElement.querySelectorAll('[role="tabpanel"]')

    await userEvent.tab()
    await expect(attempts).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(details).toHaveFocus()
    await waitFor(() => expect(details).toHaveAttribute('aria-selected', 'true'))
    await expect(panels[1]).toBeVisible()
    await expect(panels[0]).not.toBeVisible()

    await userEvent.keyboard('{End}')
    await waitFor(() => expect(notes).toHaveAttribute('aria-selected', 'true'))
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(attempts).toHaveAttribute('aria-selected', 'true'))
    await expect(attempts).toHaveFocus()

    // the next Tab stop is the panel, not the other tabs
    await userEvent.tab()
    await expect(panels[0]).toHaveFocus()
  }
}
