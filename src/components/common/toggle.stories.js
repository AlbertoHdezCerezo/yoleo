import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { ToggleController } from './toggle_controller.js'

export default { title: 'Common/Toggle', parameters: { layout: 'fullscreen' } }

const WORDS = { onText: 'On', offText: 'Off' }
const WARN = 'Warn me about documents nearing 50 days'
const RESTART = 'Restart interrupted downloads'
const FIND_LINKS = 'Find document links on the pages I visit'

// Fits a phone-width panel; a little wider once there is room.
const ROW = 'tw:flex tw:w-64 tw:sm:w-72 tw:items-center tw:justify-between tw:gap-4'

/**
 * The sheet's setting row, label on the left and the switch on the right, with the view that owns the
 * setting stood in for: it takes the state the switch asks for and renders it again with it.
 *
 * @param {{ id: string, label: string, checked?: boolean, inactive?: boolean, words?: boolean }} options
 * @returns {HTMLDivElement}
 */
const setting = ({ id, label, checked = false, inactive = false, words = true }) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = on => render(html`
    <div class=${ROW} @yo-common--toggle:change=${({ detail }) => draw(detail.checked)}>
      <span id=${`${id}-label`} class="tw:min-w-0 tw:text-sm tw:text-ink">${label}</span>
      ${ToggleController.render({ id, inactive, values: { checked: on, ...(words && WORDS) }, aria: { labelledby: `${id}-label` } })}
    </div>`, container)
  draw(checked)
  return container
}

// Ids take the appearance, since Overview shows a panel per appearance on the same page.
const states = appearance => column(
  example('Off', setting({ id: `warn-off-${appearance}`, label: WARN })),
  example('On', setting({ id: `warn-on-${appearance}`, label: WARN, checked: true })))

const inactive = appearance => column(
  example('Inactive · off', setting({ id: `inactive-off-${appearance}`, label: FIND_LINKS, inactive: true })),
  example('Inactive · on', setting({ id: `inactive-on-${appearance}`, label: FIND_LINKS, inactive: true, checked: true })))

const withoutWords = appearance => column(
  example('Off · no words', setting({ id: `bare-off-${appearance}`, label: RESTART, words: false })),
  example('On · no words', setting({ id: `bare-on-${appearance}`, label: RESTART, words: false, checked: true })))

const preferences = appearance => column(
  example('Restart interrupted downloads · on', setting({ id: `restart-${appearance}`, label: RESTART, checked: true })),
  example('Find document links · off', setting({ id: `find-links-${appearance}`, label: FIND_LINKS })))

const PRESS_ME = 'Press any switch to turn it on or off: the row stands in for the view that owns the setting.'

export const Overview = {
  render: () => showcase(
    section({
      title: 'Toggle',
      description: 'An on/off switch for a setting that applies at once, never with Save. The state shows in the ' +
        `knob's position, the fill and, when given, the words. ${PRESS_ME}`
    }, appearances(appearance => html`
      ${group('On and off', states(appearance))}
      ${group('Inactive', inactive(appearance))}
      ${group('Without words', withoutWords(appearance))}
      ${group('Preferences', preferences(appearance))}`)))
}

export const Playground = playground(ToggleController, {
  args: { ...WORDS, id: 'playground-toggle', aria: { labelledby: 'playground-toggle-label' } },
  // The switch only asks for the other state: change checked from the Controls panel.
  frame: toggle => html`
    <div class=${ROW}>
      <span id="playground-toggle-label" class="tw:min-w-0 tw:text-sm tw:text-ink">${WARN}</span>
      ${toggle}
    </div>`
})

export const OnAndOff = {
  render: () => showcase(section({
    title: 'On and off',
    description: 'Off, the knob sits on the left of an empty track; on, it moves right and the track fills with ink. ' +
      `The words say the state too. ${PRESS_ME}`
  }, appearances(states)))
}

export const Preferences = {
  render: () => showcase(section({
    title: 'Preferences',
    description: 'The preferences agreed in round 2. Each applies when pressed; the view saves it in the background, ' +
      'and renders the switch back to its old state, with a reason next to it, when it can\'t.'
  }, appearances(preferences)))
}

export const WithoutWords = {
  render: () => showcase(section({
    title: 'Without words',
    description: 'For a view that says the state in its own words next to the switch. ' +
      'The knob\'s position and the fill still show it.'
  }, appearances(withoutWords)))
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'Greyed, with aria-disabled: it stays reachable with Tab, and pressing it does nothing.'
  }, appearances(inactive)))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab reaches the switch; Space and Enter press it, as any button. Screen readers say ' +
      '"Restart interrupted downloads, switch, off".'
  }, column(example('Tab, then Space or Enter', setting({ id: 'keyboard-restart', label: RESTART }))))),
  play: async ({ canvasElement }) => {
    const toggle = canvasElement.querySelector('[role="switch"]')
    const asked = []
    canvasElement.addEventListener('yo-common--toggle:change', ({ detail }) => asked.push(detail.checked))
    await userEvent.tab()
    await expect(toggle).toHaveFocus()

    await userEvent.keyboard(' ')
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'))

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
    await expect(asked).toEqual([true, false])
    await expect(toggle).toHaveFocus()
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every state on a dark page. Colours are theme tokens, so the switch follows the appearance.'
  }, group('On and off', states('dark')), group('Inactive', inactive('dark')),
  group('Without words', withoutWords('dark')), group('Preferences', preferences('dark'))))
}
