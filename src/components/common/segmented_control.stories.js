import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { SegmentedControlController } from './segmented_control_controller.js'

export default { title: 'Common/SegmentedControl', parameters: { layout: 'fullscreen' } }

const option = (value, label, icon) => ({ values: { value }, slots: { default: label, ...(icon && { icon: { values: { name: icon } } }) } })

const APPEARANCES = [option('browser', 'Browser'), option('light', 'Light'), option('dark', 'Dark')]
const VIEWS = [option('list', 'List', 'list'), option('folders', 'Folders', 'folder'), option('files', 'Files', 'file')]
const FORMATS = [option('pdf', 'PDF'), option('epub', 'EPUB')]
const TEXT_SIZES = [option('xs', 'XS'), option('s', 'S'), option('m', 'M'), option('l', 'L'), option('xl', 'XL')]

/**
 * The control with its visible label above it, as on set-up step 1 (PairW1): the label names the group
 * through aria-labelledby. Ids take a suffix, since a page can show the same control more than once.
 *
 * @param {{ id: string, label: string, selected: string, options: object[] }} options
 * @returns {import('lit-html').TemplateResult}
 */
const labelled = ({ id, label, selected, options }) => html`
  <div class="tw:flex tw:flex-col tw:gap-2">
    <span id=${`${id}-label`} class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">${label}</span>
    ${SegmentedControlController.render({ id, values: { selected }, slots: { options }, aria: { labelledby: `${id}-label` } })}
  </div>`

const appearance = (suffix, selected) => labelled({ id: `appearance-${selected}-${suffix}`, label: 'Appearance', selected, options: APPEARANCES })

const eachChosen = suffix => examples(
  example('Browser chosen · the default', appearance(suffix, 'browser')),
  example('Light chosen', appearance(suffix, 'light')),
  example('Dark chosen', appearance(suffix, 'dark')))

const withIcons = suffix => examples(
  example('Icon before each label', labelled({ id: `view-${suffix}`, label: 'View', selected: 'list', options: VIEWS })))

const counts = suffix => examples(
  example('Two options · the fewest', labelled({ id: `format-${suffix}`, label: 'Format', selected: 'pdf', options: FORMATS })),
  example('Five options · the most', labelled({ id: `text-size-${suffix}`, label: 'Text size', selected: 'm', options: TEXT_SIZES })))

const PRESS_ME = 'Press any option to choose it: the ink fill moves at once.'

export const Overview = {
  render: () => showcase(section({
    title: 'SegmentedControl',
    description: 'One choice from two to five options, applied at once, never with Save. The chosen option is an ink ' +
      `fill with paper text in semibold; screen readers hear it as current. ${PRESS_ME}`
  }, appearances(scheme => html`
    ${group('Appearance · each option chosen', eachChosen(scheme))}
    ${group('With icons', withIcons(scheme))}
    ${group('Two and five options', counts(scheme))}`)))
}

export const Playground = playground(SegmentedControlController, {
  args: { selected: 'browser', id: 'playground', slots: { options: APPEARANCES }, aria: { labelledby: 'playground-label' } },
  argTypes: { selected: { control: 'inline-radio', options: ['browser', 'light', 'dark'] } },
  frame: control => html`
    <div class="tw:flex tw:flex-col tw:gap-2">
      <span id="playground-label" class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">Appearance</span>
      ${control}
    </div>`
})

export const Appearance = {
  render: () => showcase(section({
    title: 'Appearance',
    description: 'Set-up step 1 and the preferences: Browser, Light or Dark, named by the visible "Appearance" ' +
      `above it. ${PRESS_ME}`
  }, appearances(eachChosen)))
}

export const WithIcons = {
  render: () => showcase(section({
    title: 'With icons',
    description: 'An icon before each label, hidden from screen readers: the label carries the meaning.'
  }, appearances(withIcons)))
}

export const TwoAndFiveOptions = {
  name: 'Two and five options',
  render: () => showcase(section({
    title: 'Two and five options',
    description: 'From two options to five, as in Primer: fewer is no choice, more no longer reads at a glance.'
  }, appearances(counts)))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab moves through the options one by one; Enter or Space chooses the focused one; the arrow keys do ' +
      'nothing. Focus stays on the pressed option. Screen readers say "Light, button, current".'
  }, column(example('Tab, then Enter or Space', appearance('keyboard', 'browser'))))),
  play: async ({ canvasElement }) => {
    const [browser, light, dark] = canvasElement.querySelectorAll('button')
    const changes = []
    canvasElement.addEventListener('yo-common--segmented-control:change', ({ detail }) => changes.push(detail.value))

    await userEvent.tab()
    await expect(browser).toHaveFocus()
    await userEvent.tab()
    await expect(light).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(light).toHaveAttribute('aria-current', 'true'))
    await expect(browser).toHaveAttribute('aria-current', 'false')

    await userEvent.tab()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(dark).toHaveAttribute('aria-current', 'true'))
    await expect(light).toHaveAttribute('aria-current', 'false')
    await expect(dark).toHaveFocus()

    // pressing the chosen one again, or an arrow key, changes nothing
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{ArrowLeft}')
    await expect(dark).toHaveFocus()
    await expect(changes).toEqual(['light', 'dark'])
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every example on a dark page. Colours are theme tokens, so the control follows the appearance.'
  }, group('Appearance · each option chosen', eachChosen('dark')), group('With icons', withIcons('dark')),
  group('Two and five options', counts('dark'))))
}
